import { Injectable } from "@nestjs/common";
import type { Network } from "@proofmark/shared";
import * as StellarSdk from "@stellar/stellar-sdk";
import { ApiError } from "../common/api-error";
import { errorMessage } from "../common/error-utils";
import { env } from "../config";

// Stellar Registry defaults (stellar-registry-build 0.3.1, verified_contract_id).
const REGISTRY_DEFAULTS = {
  testnet: "CAAXJETKPYAATU4HVVQUTE2FFBULNFGZNEOC3MS635U5K3GZLAY2HI4M",
  mainnet: "CDU4M3LDIOUJJ5F3YXKJ4EJEP5VPRPG6N2LJ5HOQIMN7MNGL3NS3EGUY",
} as const;

const MAINNET_RPC_URL = "https://mainnet.sorobanrpc.com";
const MAINNET_PASSPHRASE = "Public Global Stellar Network ; September 2015";
const DUMMY_SIM_SOURCE = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";
const SIM_BASE_FEE = "100";
const REGISTRY_SIM_TIMEOUT_SECONDS = 30;
const RECORD_TX_TIMEOUT_SECONDS = 60;
const RECORD_POLL_ATTEMPTS = 30;
const RECORD_POLL_INTERVAL_MS = 1000;
const CONTRACT_ID_LENGTH = 56;
const WASM_HASH_PATTERN = /^[0-9a-f]{64}$/;
const TRANSIENT_RPC_ERROR_PATTERN = /timeout|ECONN|fetch failed|ENOTFOUND|503|429/i;

const VERDICT_LEVEL_CODE = {
  NONE: 0,
  ATTESTED: 1,
  MATCHED: 2,
  MISMATCH: 3,
} as const;

export type RecordableLevel = keyof typeof VERDICT_LEVEL_CODE;
export type FootprintContract = { contractId: string; wasmHash: string | null; isBuiltIn: boolean };

@Injectable()
export class StellarService {
  private server(network: string = env().STELLAR_NETWORK) {
    const url = network === "mainnet" && env().STELLAR_NETWORK !== "mainnet" ? MAINNET_RPC_URL : env().STELLAR_RPC_URL;
    return new StellarSdk.rpc.Server(url, { allowHttp: url.startsWith("http://") });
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
      const res = await this.server(network).getLedgerEntries(ledgerKey);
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
      throw this.wrapRpcError(error);
    }
  }

  async getWasmBytes(network: Network, wasmHash: string): Promise<Buffer> {
    this.assertNetwork(network);
    try {
      const key = StellarSdk.xdr.LedgerKey.contractCode(
        new StellarSdk.xdr.LedgerKeyContractCode({ hash: Buffer.from(wasmHash, "hex") }),
      );
      const res = await this.server(network).getLedgerEntries(key);
      const entry = res.entries[0];
      if (!entry) throw new ApiError(404, "NOT_FOUND", "Code not found on-chain.");
      return Buffer.from(entry.val.contractCode().code());
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw this.wrapRpcError(error);
    }
  }

  async simulateFootprint(
    unsignedTxXdr: string,
    network: Network = env().STELLAR_NETWORK,
  ): Promise<FootprintContract[]> {
    this.assertNetwork(network);
    try {
      const tx = StellarSdk.TransactionBuilder.fromXDR(unsignedTxXdr, this.passphrase(network));
      if (!("operations" in tx)) {
        throw new ApiError(400, "INVALID_TX", "Proofmark checks Soroban contract calls. This transaction has none.");
      }
      const ops = tx.operations;
      if (ops.length !== 1 || ops[0].type !== "invokeHostFunction") {
        throw new ApiError(400, "INVALID_TX", "Proofmark checks Soroban contract calls. This transaction has none.");
      }
      const sim = await this.server(network).simulateTransaction(tx);
      if (StellarSdk.rpc.Api.isSimulationError(sim)) {
        const msg = (sim as { error?: string }).error || "Simulation failed.";
        throw new ApiError(422, "INVALID_TX", msg);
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

      const invoked = extractInvokedContractId(ops[0] as StellarSdk.Operation.InvokeHostFunction);
      if (invoked) {
        contracts.sort((a, b) => (a.contractId === invoked ? -1 : b.contractId === invoked ? 1 : 0));
      }
      return contracts;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw this.wrapRpcError(error);
    }
  }

  /**
   * Resolve a Stellar Registry name (with or without an unverified/ prefix) by
   * simulating `fetch_contract_id(contract_name)` on the Registry contract.
   * Returns null when the name is not registered or the Registry is not configured.
   */
  async registryLookup(name: string): Promise<{ contractId: string; checkedCompromised?: boolean } | null> {
    const cfg = env();
    const registryId =
      cfg.REGISTRY_CONTRACT_ID ??
      (cfg.STELLAR_NETWORK === "testnet" ? REGISTRY_DEFAULTS.testnet : REGISTRY_DEFAULTS.mainnet);
    if (!registryId) return null;
    try {
      const server = this.server(cfg.STELLAR_NETWORK);
      const registry = new StellarSdk.Contract(registryId);
      const source = new StellarSdk.Account(DUMMY_SIM_SOURCE, "0");
      const candidates = name.includes("/") ? [name] : [name, `unverified/${name}`, `verified/${name}`];
      for (const candidate of candidates) {
        const tx = new StellarSdk.TransactionBuilder(source, {
          fee: SIM_BASE_FEE,
          networkPassphrase: cfg.STELLAR_NETWORK_PASSPHRASE,
        })
          .addOperation(registry.call("fetch_contract_id", StellarSdk.nativeToScVal(candidate, { type: "string" })))
          .setTimeout(REGISTRY_SIM_TIMEOUT_SECONDS)
          .build();
        const sim = await server.simulateTransaction(tx);
        if (StellarSdk.rpc.Api.isSimulationError(sim)) continue;
        const retval = (sim as { result?: { retval?: StellarSdk.xdr.ScVal } }).result?.retval;
        if (!retval) continue;
        let id: unknown;
        try {
          id = StellarSdk.scValToNative(retval);
        } catch {
          id = null;
        }
        if (typeof id === "string" && id.startsWith("C") && id.length === CONTRACT_ID_LENGTH) {
          return { contractId: id };
        }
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
      const server = this.server(cfg.STELLAR_NETWORK);
      const contract = new StellarSdk.Contract(cfg.VERDICTS_CONTRACT_ID);
      const verifierKey = StellarSdk.Keypair.fromSecret(cfg.VERIFIER_SECRET);
      const verifierAddr = verifierKey.publicKey();
      const levelVal = StellarSdk.xdr.ScVal.scvU32(VERDICT_LEVEL_CODE[level]);
      const account = await server.getAccount(verifierAddr);
      const tx = new StellarSdk.TransactionBuilder(account, {
        fee: StellarSdk.BASE_FEE,
        networkPassphrase: cfg.STELLAR_NETWORK_PASSPHRASE,
      })
        .addOperation(
          contract.call(
            "record",
            new StellarSdk.Address(verifierAddr).toScVal(),
            StellarSdk.nativeToScVal(Buffer.from(wasmHash, "hex"), { type: "bytes" }),
            levelVal,
            StellarSdk.nativeToScVal(Buffer.from(evidenceSha256, "hex"), { type: "bytes" }),
            StellarSdk.nativeToScVal(evidenceUri, { type: "string" }),
          ),
        )
        .setTimeout(RECORD_TX_TIMEOUT_SECONDS)
        .build();
      const prepared = await server.prepareTransaction(tx);
      prepared.sign(verifierKey);
      const sent = await server.sendTransaction(prepared);
      if (sent.status === "ERROR") throw new Error("sendTransaction returned ERROR");
      const hash = sent.hash;
      for (let attempt = 0; attempt < RECORD_POLL_ATTEMPTS; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, RECORD_POLL_INTERVAL_MS));
        const res = await server.getTransaction(hash);
        if (res.status === "SUCCESS") return hash;
        if (res.status === "FAILED") throw new Error("record transaction failed");
      }
      return hash;
    } catch (error) {
      console.warn(`[proofmark] on-chain record skipped: ${errorMessage(error)}`);
      return null;
    }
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
      const tx = new StellarSdk.TransactionBuilder(new StellarSdk.Account(DUMMY_SIM_SOURCE, "0"), {
        fee: SIM_BASE_FEE,
        networkPassphrase: cfg.STELLAR_NETWORK_PASSPHRASE,
      })
        .addOperation(
          new StellarSdk.Contract(cfg.VERDICTS_CONTRACT_ID).call(
            "get",
            StellarSdk.nativeToScVal(Buffer.from(wasmHash, "hex"), { type: "bytes" }),
            new StellarSdk.Address(verifier).toScVal(),
          ),
        )
        .setTimeout(REGISTRY_SIM_TIMEOUT_SECONDS)
        .build();
      const sim = await this.server(cfg.STELLAR_NETWORK).simulateTransaction(tx);
      if (StellarSdk.rpc.Api.isSimulationError(sim) || !sim.result) return "unknown";
      const record = StellarSdk.scValToNative(sim.result.retval) as { level: number; evidence_uri: string | Buffer } | null;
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

  private wrapRpcError(error: unknown): ApiError {
    const msg = errorMessage(error);
    if (TRANSIENT_RPC_ERROR_PATTERN.test(msg)) {
      return new ApiError(503, "RPC_DOWN", "Stellar testnet isn't answering right now. Try again in a minute.");
    }
    return new ApiError(503, "RPC_DOWN", "Stellar testnet isn't answering right now. Try again in a minute.", { cause: msg });
  }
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
