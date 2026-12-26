import { Injectable } from "@nestjs/common";
import type { Network, TokenMove } from "@proofmark/shared";
import * as StellarSdk from "@stellar/stellar-sdk";
import { ApiError } from "../common/api-error";
import { inAccountOrder } from "../common/account-queue";
import { errorMessage } from "../common/error-utils";
import { retry } from "../common/retry";
import { env } from "../config";
import { isContractId } from "../domain/hash";
import { namedAddresses, readTokenMoves, unexpectedMoves } from "../domain/token-moves";

// Stellar Registry defaults (stellar-registry-build 0.3.1, verified_contract_id).
const REGISTRY_DEFAULTS = {
  testnet: "CAAXJETKPYAATU4HVVQUTE2FFBULNFGZNEOC3MS635U5K3GZLAY2HI4M",
  mainnet: "CDU4M3LDIOUJJ5F3YXKJ4EJEP5VPRPG6N2LJ5HOQIMN7MNGL3NS3EGUY",
} as const;

// Public servers with their own limits, so when one is busy the next one answers.
const MAINNET_RPC_URLS = ["https://rpc.lightsail.network", "https://mainnet.sorobanrpc.com"];
const MAINNET_PASSPHRASE = "Public Global Stellar Network ; September 2015";
const DUMMY_SIM_SOURCE = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";
const RPC_TIMEOUT_MS = 8000;
const SIM_BASE_FEE = "100";
const NO_CONTRACT_CALL = "Proofmark checks Soroban contract calls. This transaction has none.";
const SIM_TIMEOUT_SECONDS = 30;
const RECORD_TX_TIMEOUT_SECONDS = 60;
const RECORD_POLL_ATTEMPTS = 30;
const RECORD_POLL_INTERVAL_MS = 1000;
const WASM_HASH_PATTERN = /^[0-9a-f]{64}$/;

const VERDICT_LEVEL_CODE = {
  NONE: 0,
  ATTESTED: 1,
  MATCHED: 2,
  MISMATCH: 3,
} as const;

export type RecordableLevel = keyof typeof VERDICT_LEVEL_CODE;
export type FootprintContract = { contractId: string; wasmHash: string | null; isBuiltIn: boolean };
export type Simulation = { contracts: FootprintContract[]; moves: TokenMove[]; unexpected: TokenMove[] };

@Injectable()
export class StellarService {
  private server(url: string = env().STELLAR_RPC_URL) {
    return new StellarSdk.rpc.Server(url, { allowHttp: url.startsWith("http://"), timeout: RPC_TIMEOUT_MS });
  }

  /** Reads from the network's servers in turn until one answers. */
  private async read<T>(network: Network, run: (server: StellarSdk.rpc.Server) => Promise<T>): Promise<T> {
    const urls = network === "mainnet" && env().STELLAR_NETWORK !== "mainnet" ? MAINNET_RPC_URLS : [env().STELLAR_RPC_URL];
    let failure: unknown;
    // With only one server to ask, a dropped connection gets a second try.
    for (const url of urls.length > 1 ? urls : [...urls, ...urls]) {
      try {
        return await run(this.server(url));
      } catch (error) {
        failure = error;
      }
    }
    throw failure;
  }

  async latestLedger(): Promise<number> {
    return (await this.server().getLatestLedger()).sequence;
  }

  private passphrase(network: Network): string {
    return network === "mainnet" ? MAINNET_PASSPHRASE : env().STELLAR_NETWORK_PASSPHRASE;
  }

  async getContractWasmHash(
    network: Network,
    contractId: string,
  ): Promise<{ wasmHash: string | null; isBuiltIn: boolean }> {
    this.assertNetwork(network);
    try {
      const ledgerKey = StellarSdk.xdr.LedgerKey.contractData(
        new StellarSdk.xdr.LedgerKeyContractData({
          contract: new StellarSdk.Address(contractId).toScAddress(),
          key: StellarSdk.xdr.ScVal.scvLedgerKeyContractInstance(),
          durability: StellarSdk.xdr.ContractDataDurability.persistent(),
        }),
      );
      const res = await this.read(network, (server) => server.getLedgerEntries(ledgerKey));
      const entry = res.entries[0];
      if (!entry) throw new ApiError(404, "NOT_FOUND", "Contract not found on-chain.");
      const executable = entry.val.contractData().val().instance().executable();
      switch (executable.switch().name) {
        case "contractExecutableWasm":
          return { wasmHash: Buffer.from(executable.wasmHash()).toString("hex"), isBuiltIn: false };
        case "contractExecutableStellarAsset":
          return { wasmHash: null, isBuiltIn: true };
        default:
          return { wasmHash: null, isBuiltIn: false };
      }
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw this.wrapRpcError(error, network);
    }
  }

  async getWasmBytes(network: Network, wasmHash: string): Promise<Buffer> {
    this.assertNetwork(network);
    try {
      const key = StellarSdk.xdr.LedgerKey.contractCode(
        new StellarSdk.xdr.LedgerKeyContractCode({ hash: Buffer.from(wasmHash, "hex") }),
      );
      const res = await this.read(network, (server) => server.getLedgerEntries(key));
      const entry = res.entries[0];
      if (!entry) throw new ApiError(404, "NOT_FOUND", "Code not found on-chain.");
      return Buffer.from(entry.val.contractCode().code());
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw this.wrapRpcError(error, network);
    }
  }

  async simulateFootprint(
    unsignedTxXdr: string,
    network: Network = env().STELLAR_NETWORK,
  ): Promise<Simulation> {
    this.assertNetwork(network);
    try {
      // A fee bump only changes who pays. What it does is in the transaction inside.
      const parsed = this.parseTransaction(unsignedTxXdr, network);
      const tx = "innerTransaction" in parsed ? parsed.innerTransaction : parsed;
      const ops = tx.operations;
      if (ops.length !== 1 || ops[0].type !== "invokeHostFunction") {
        throw new ApiError(400, "NO_CONTRACT_CALL", NO_CONTRACT_CALL);
      }
      const invoked = extractInvokedContractId(ops[0]);
      if (!invoked) {
        throw new ApiError(
          400,
          "INVALID_TX",
          "This transaction uploads or creates a contract instead of calling one, so there is no code to check yet.",
        );
      }
      const sim = await this.read(network, (server) => server.simulateTransaction(tx));
      if (StellarSdk.rpc.Api.isSimulationError(sim)) {
        throw new ApiError(422, "INVALID_TX", explainSimulationError(sim.error), { cause: sim.error });
      }
      if (!("transactionData" in sim) || !sim.transactionData) {
        throw new ApiError(422, "INVALID_TX", "Simulation returned no footprint.");
      }
      const footprint = sim.transactionData.build().resources().footprint();
      const keys = [...footprint.readOnly(), ...footprint.readWrite()];
      const contractIds = new Set<string>();

      for (const key of keys) {
        if (key.switch().name !== "contractData") continue;
        const contractData = key.contractData();
        if (contractData.key().switch().name === "scvLedgerKeyContractInstance") {
          contractIds.add(StellarSdk.Address.fromScAddress(contractData.contract()).toString());
        }
      }

      const contracts: FootprintContract[] = [];
      for (const contractId of contractIds) {
        try {
          const info = await this.getContractWasmHash(network, contractId);
          contracts.push({ contractId, wasmHash: info.wasmHash, isBuiltIn: info.isBuiltIn });
        } catch {
          contracts.push({ contractId, wasmHash: null, isBuiltIn: false });
        }
      }

      contracts.sort((a, b) => (a.contractId === invoked ? -1 : b.contractId === invoked ? 1 : 0));
      const moves = readTokenMoves(sim.events ?? [], this.passphrase(network));
      const signer = ops[0].source ?? tx.source;
      const named = namedAddresses(ops[0].func.invokeContract().args());
      return { contracts, moves, unexpected: unexpectedMoves(moves, [signer, tx.source, ...named, ...contractIds]) };
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw this.wrapRpcError(error, network);
    }
  }

  /**
   * Resolve a Stellar Registry name (with or without an unverified/ prefix) by
   * simulating `fetch_contract_id(contract_name)` on the Registry contract.
   * Returns null when the name is not registered or the Registry is not configured.
   */
  async registryLookup(name: string): Promise<{ contractId: string } | null> {
    const cfg = env();
    const registryId =
      cfg.REGISTRY_CONTRACT_ID ??
      (cfg.STELLAR_NETWORK === "testnet" ? REGISTRY_DEFAULTS.testnet : REGISTRY_DEFAULTS.mainnet);
    if (!registryId) return null;
    try {
      const candidates = name.includes("/") ? [name] : [name, `unverified/${name}`, `verified/${name}`];
      for (const candidate of candidates) {
        const id = await this.callReadOnly(registryId, "fetch_contract_id", [
          StellarSdk.nativeToScVal(candidate, { type: "string" }),
        ]);
        if (typeof id === "string" && isContractId(id)) return { contractId: id };
      }
      return null;
    } catch (error) {
      console.warn(`[proofmark] registry lookup failed: ${errorMessage(error)}`);
      return null;
    }
  }

  /**
   * Write a verdict to the proofmark-verdicts contract on testnet with the
   * allowlisted verifier key. Returns the transaction hash, or null when the
   * verdicts contract or verifier secret is not configured.
   */
  async recordVerdict(
    wasmHash: string,
    level: RecordableLevel,
    evidenceSha256: string,
    evidenceUri: string,
  ): Promise<string | null> {
    const cfg = env();
    if (!cfg.VERDICTS_CONTRACT_ID || !cfg.VERIFIER_SECRET) return null;
    if (!WASM_HASH_PATTERN.test(wasmHash)) return null;
    this.assertNetwork(cfg.STELLAR_NETWORK, true);
    try {
      const verifier = StellarSdk.Keypair.fromSecret(cfg.VERIFIER_SECRET);
      const call = new StellarSdk.Contract(cfg.VERDICTS_CONTRACT_ID).call(
        "record",
        new StellarSdk.Address(verifier.publicKey()).toScVal(),
        StellarSdk.nativeToScVal(Buffer.from(wasmHash, "hex"), { type: "bytes" }),
        StellarSdk.xdr.ScVal.scvU32(VERDICT_LEVEL_CODE[level]),
        StellarSdk.nativeToScVal(Buffer.from(evidenceSha256, "hex"), { type: "bytes" }),
        StellarSdk.nativeToScVal(evidenceUri, { type: "string" }),
      );
      return await inAccountOrder(verifier.publicKey(), () => this.signAndSend(verifier, call));
    } catch (error) {
      console.warn(`[proofmark] on-chain record skipped: ${errorMessage(error)}`);
      return null;
    }
  }

  /** Sends one operation and waits for it to land. Throws if the network refuses it. */
  private async signAndSend(signer: StellarSdk.Keypair, operation: StellarSdk.xdr.Operation): Promise<string> {
    const server = this.server();
    // Nothing is sent until this works, so it is safe to repeat when a server is behind or doesn't answer.
    const prepared = await retry(async () => {
      const tx = new StellarSdk.TransactionBuilder(await server.getAccount(signer.publicKey()), {
        fee: StellarSdk.BASE_FEE,
        networkPassphrase: env().STELLAR_NETWORK_PASSPHRASE,
      })
        .addOperation(operation)
        .setTimeout(RECORD_TX_TIMEOUT_SECONDS)
        .build();
      return server.prepareTransaction(tx);
    });
    prepared.sign(signer);
    const sent = await server.sendTransaction(prepared);
    if (sent.status === "ERROR") throw new Error("Stellar refused the transaction");
    for (let attempt = 0; attempt < RECORD_POLL_ATTEMPTS; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, RECORD_POLL_INTERVAL_MS));
      const { status } = await server.getTransaction(sent.hash);
      if (status === "SUCCESS") return sent.hash;
      if (status === "FAILED") throw new Error("the transaction failed");
    }
    return sent.hash;
  }

  /** Calls a contract without sending anything. Undefined when the call itself fails. */
  private async callReadOnly(contractId: string, method: string, args: StellarSdk.xdr.ScVal[]): Promise<unknown> {
    const tx = new StellarSdk.TransactionBuilder(new StellarSdk.Account(DUMMY_SIM_SOURCE, "0"), {
      fee: SIM_BASE_FEE,
      networkPassphrase: env().STELLAR_NETWORK_PASSPHRASE,
    })
      .addOperation(new StellarSdk.Contract(contractId).call(method, ...args))
      .setTimeout(SIM_TIMEOUT_SECONDS)
      .build();
    const sim = await this.server().simulateTransaction(tx);
    if (StellarSdk.rpc.Api.isSimulationError(sim) || !sim.result) return undefined;
    return StellarSdk.scValToNative(sim.result.retval);
  }

  /**
   * What proofmark-verdicts holds for this code from our verifier. Null when there is no record,
   * "unknown" when we couldn't read it.
   */
  async readVerdict(wasmHash: string): Promise<{ level: RecordableLevel; evidenceUri: string } | null | "unknown"> {
    const cfg = env();
    if (!cfg.VERDICTS_CONTRACT_ID || !cfg.VERIFIER_SECRET || !WASM_HASH_PATTERN.test(wasmHash)) return "unknown";
    try {
      const verifier = StellarSdk.Keypair.fromSecret(cfg.VERIFIER_SECRET).publicKey();
      const record = (await this.callReadOnly(cfg.VERDICTS_CONTRACT_ID, "get", [
        StellarSdk.nativeToScVal(Buffer.from(wasmHash, "hex"), { type: "bytes" }),
        new StellarSdk.Address(verifier).toScVal(),
      ])) as { level: number; evidence_uri: string | Buffer } | null | undefined;
      if (record === undefined) return "unknown";
      if (!record) return null;
      const level = (Object.keys(VERDICT_LEVEL_CODE) as RecordableLevel[]).find((l) => VERDICT_LEVEL_CODE[l] === record.level);
      return level ? { level, evidenceUri: String(record.evidence_uri) } : "unknown";
    } catch {
      return "unknown";
    }
  }

  /** Reads are allowed on mainnet (read-only lookups); writes only on the configured network. */
  private assertNetwork(network: string, write = false) {
    const expected = env().STELLAR_NETWORK;
    if (network !== expected && !(network === "mainnet" && !write)) {
      throw new ApiError(400, "BAD_REQUEST", `Only ${expected} is supported.`);
    }
  }

  private parseTransaction(unsignedTxXdr: string, network: Network) {
    try {
      return StellarSdk.TransactionBuilder.fromXDR(unsignedTxXdr.trim(), this.passphrase(network));
    } catch {
      throw new ApiError(400, "INVALID_TX", "We couldn't read this transaction. It should be the unsigned transaction in base64 (XDR).");
    }
  }

  /**
   * True when `txHash` landed on this network and calls one of `contractIds`. Null when the network
   * doesn't know the transaction (yet).
   */
  async callsOneOf(network: Network, txHash: string, contractIds: string[]): Promise<boolean | null> {
    this.assertNetwork(network);
    try {
      const res = await this.read(network, (server) => server.getTransaction(txHash));
      if (res.status === StellarSdk.rpc.Api.GetTransactionStatus.NOT_FOUND) return null;
      if (res.status !== StellarSdk.rpc.Api.GetTransactionStatus.SUCCESS) return false;
      const parsed = this.parseTransaction(res.envelopeXdr.toXDR("base64"), network);
      const tx = "innerTransaction" in parsed ? parsed.innerTransaction : parsed;
      return tx.operations.some((op) => {
        const invoked = op.type === "invokeHostFunction" ? extractInvokedContractId(op) : null;
        return invoked !== null && contractIds.includes(invoked);
      });
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw this.wrapRpcError(error, network);
    }
  }

  private wrapRpcError(error: unknown, network: string): ApiError {
    console.warn(`[proofmark] Stellar ${network} RPC failed: ${errorMessage(error)}`);
    return new ApiError(503, "RPC_DOWN", `Stellar ${network} isn't answering right now. Try again in a minute.`);
  }
}

/** The first line of a HostError is a code, and the rest is a debug log. Say what it means instead. */
function explainSimulationError(raw: string): string {
  if (/trustline|#13\b/i.test(raw)) return "Stellar refused this transaction in a test run: the account can't hold this token yet.";
  if (/#10\b|balance is not sufficient|insufficient/i.test(raw)) {
    return "Stellar refused this transaction in a test run: there isn't enough balance.";
  }
  if (/MissingValue|non-existent contract|not found/i.test(raw)) {
    return "Stellar refused this transaction in a test run: it uses a contract or a value that doesn't exist on this network.";
  }
  const code = /Error\((\w+), #?(\w+)\)/.exec(raw);
  return `Stellar refused this transaction in a test run${code ? ` (${code[1]} error ${code[2]})` : ""}. Signing it would fail too.`;
}

function extractInvokedContractId(op: StellarSdk.Operation.InvokeHostFunction): string | null {
  try {
    const hostFn = op.func;
    if (hostFn.switch().name === "hostFunctionTypeInvokeContract") {
      return StellarSdk.Address.fromScAddress(hostFn.invokeContract().contractAddress()).toString();
    }
  } catch {
    // Non-contract host function or malformed address; fall back to footprint order.
  }
  return null;
}
