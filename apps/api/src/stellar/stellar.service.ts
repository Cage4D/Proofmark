import { Injectable } from "@nestjs/common";
import * as StellarSdk from "@stellar/stellar-sdk";
import { env } from "../config";
import { ApiError } from "../common/api-error";

// Stellar Registry defaults (stellar-registry-build 0.3.1, verified_contract_id).
const REGISTRY_DEFAULTS = {
  testnet: "CAAXJETKPYAATU4HVVQUTE2FFBULNFGZNEOC3MS635U5K3GZLAY2HI4M",
  mainnet: "CDU4M3LDIOUJJ5F3YXKJ4EJEP5VPRPG6N2LJ5HOQIMN7MNGL3NS3EGUY",
} as const;

const MAINNET_RPC_URL = "https://mainnet.sorobanrpc.com";
const MAINNET_PASSPHRASE = "Public Global Stellar Network ; September 2015";

export type FootprintContract = { contractId: string; wasmHash: string | null; isBuiltIn: boolean };

@Injectable()
export class StellarService {
  private server(network: string = env().STELLAR_NETWORK) {
    const url = network === "mainnet" && env().STELLAR_NETWORK !== "mainnet" ? MAINNET_RPC_URL : env().STELLAR_RPC_URL;
    return new StellarSdk.rpc.Server(url, { allowHttp: url.startsWith("http://") });
  }

  private passphrase(network: string): string {
    return network === "mainnet" ? MAINNET_PASSPHRASE : env().STELLAR_NETWORK_PASSPHRASE;
  }

  async getContractWasmHash(network: "testnet" | "mainnet", contractId: string): Promise<{ wasmHash: string | null; isBuiltIn: boolean }> {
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
      const data = entry.val.contractData();
      const instance = data.val().instance();
      const executable = instance.executable();
      switch (executable.switch().name) {
        case "contractExecutableWasm":
          return { wasmHash: Buffer.from(executable.wasmHash()).toString("hex"), isBuiltIn: false };
        case "contractExecutableStellarAsset":
          return { wasmHash: null, isBuiltIn: true };
        default:
          return { wasmHash: null, isBuiltIn: false };
      }
    } catch (e) {
      if (e instanceof ApiError) throw e;
      throw this.wrapRpcError(e);
    }
  }

  async getWasmBytes(network: "testnet" | "mainnet", wasmHash: string): Promise<Buffer> {
    this.assertNetwork(network);
    try {
      const key = StellarSdk.xdr.LedgerKey.contractCode(
        new StellarSdk.xdr.LedgerKeyContractCode({ hash: Buffer.from(wasmHash, "hex") }),
      );
      const res = await this.server(network).getLedgerEntries(key);
      const entry = res.entries[0];
      if (!entry) throw new ApiError(404, "NOT_FOUND", "Code not found on-chain.");
      const code = entry.val.contractCode();
      return Buffer.from(code.code());
    } catch (e) {
      if (e instanceof ApiError) throw e;
      throw this.wrapRpcError(e);
    }
  }

  async simulateFootprint(unsignedTxXdr: string): Promise<FootprintContract[]> {
    try {
      const tx = StellarSdk.TransactionBuilder.fromXDR(unsignedTxXdr, env().STELLAR_NETWORK_PASSPHRASE);
      if (!("operations" in tx)) throw new ApiError(400, "INVALID_TX", "Proofmark checks Soroban contract calls. This transaction has none.");
      const ops = tx.operations;
      if (ops.length !== 1 || ops[0].type !== "invokeHostFunction") {
        throw new ApiError(400, "INVALID_TX", "Proofmark checks Soroban contract calls. This transaction has none.");
      }
      const sim = await this.server(env().STELLAR_NETWORK).simulateTransaction(tx);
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
      const codeHashes = new Set<string>();

      for (const key of keys) {
        switch (key.switch().name) {
          case "contractData": {
            const cd = key.contractData();
            if (cd.key().switch().name === "scvLedgerKeyContractInstance") {
              contractIds.add(StellarSdk.Address.fromScAddress(cd.contract()).toString());
            }
            break;
          }
          case "contractCode": {
            codeHashes.add(Buffer.from(key.contractCode().hash()).toString("hex"));
            break;
          }
          default:
            break;
        }
      }

      // Map contract instances to wasm hashes
      const out: FootprintContract[] = [];
      for (const contractId of contractIds) {
        try {
          const info = await this.getContractWasmHash("testnet", contractId);
          out.push({ contractId, wasmHash: info.wasmHash, isBuiltIn: info.isBuiltIn });
        } catch {
          out.push({ contractId, wasmHash: null, isBuiltIn: false });
        }
      }

      // Include code hashes that didn't map to a contract instance (rare) as hash-only entries
      const knownHashes = new Set(out.map((c) => c.wasmHash).filter(Boolean));
      for (const hash of codeHashes) {
        if (!knownHashes.has(hash)) {
          // no contractId known; skip adding a fake contract row
        }
      }

      // Ensure invoked contract is first
      const op = ops[0] as StellarSdk.Operation.InvokeHostFunction;
      const invoked = extractInvokedContractId(op);
      if (invoked) {
        out.sort((a, b) => (a.contractId === invoked ? -1 : b.contractId === invoked ? 1 : 0));
      }
      return out;
    } catch (e) {
      if (e instanceof ApiError) throw e;
      throw this.wrapRpcError(e);
    }
  }

  /**
   * Resolve a Stellar Registry name (with or without an unverified/ prefix) by
   * simulating `fetch_contract_id(contract_name)` on the Registry contract.
   * Returns null when the name is not registered or the Registry is not configured.
   */
  async registryLookup(name: string): Promise<{ contractId: string; checkedCompromised?: boolean } | null> {
    const cfg = env();
    const registryId = cfg.REGISTRY_CONTRACT_ID ?? (cfg.STELLAR_NETWORK === "testnet" ? REGISTRY_DEFAULTS.testnet : REGISTRY_DEFAULTS.mainnet);
    if (!registryId) return null;
    try {
      const server = this.server(cfg.STELLAR_NETWORK);
      const registry = new StellarSdk.Contract(registryId);
      const source = new StellarSdk.Account("GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF", "0");
      const candidates = name.includes("/") ? [name] : [name, `unverified/${name}`, `verified/${name}`];
      for (const candidate of candidates) {
        const tx = new StellarSdk.TransactionBuilder(source, { fee: "100", networkPassphrase: cfg.STELLAR_NETWORK_PASSPHRASE })
          .addOperation(registry.call("fetch_contract_id", StellarSdk.nativeToScVal(candidate, { type: "string" })))
          .setTimeout(30)
          .build();
        const sim = await server.simulateTransaction(tx);
        if (StellarSdk.rpc.Api.isSimulationError(sim)) continue;
        const retval = (sim as { result?: { retval?: unknown } }).result?.retval;
        if (!retval) continue;
        let id: unknown;
        try {
          id = StellarSdk.scValToNative(retval as any);
        } catch {
          id = null;
        }
        if (typeof id === "string" && id.startsWith("C") && id.length === 56) {
          return { contractId: id };
        }
      }
      return null;
    } catch (e) {
      console.warn(`[proofmark] registry lookup failed: ${e instanceof Error ? e.message : String(e)}`);
      return null;
    }
  }

  /**
   * Write a verdict to the proofmark-verdicts contract on testnet with the
   * allowlisted verifier key. Returns the transaction hash, or null when the
   * verdicts contract or verifier secret is not configured.
   */
  async recordVerdict(wasmHash: string, level: "NONE" | "ATTESTED" | "MATCHED" | "MISMATCH", evidenceSha256: string, evidenceUri: string): Promise<string | null> {
    const cfg = env();
    if (!cfg.VERDICTS_CONTRACT_ID || !cfg.VERIFIER_SECRET) return null;
    if (!/^[0-9a-f]{64}$/.test(wasmHash)) return null;
    this.assertNetwork(cfg.STELLAR_NETWORK, true);
    try {
      const server = this.server(cfg.STELLAR_NETWORK);
      const contract = new StellarSdk.Contract(cfg.VERDICTS_CONTRACT_ID);
      const verifierKey = StellarSdk.Keypair.fromSecret(cfg.VERIFIER_SECRET);
      const verifierAddr = verifierKey.publicKey();
      const levelName = { NONE: 0, ATTESTED: 1, MATCHED: 2, MISMATCH: 3 } as const;
      const levelVal = StellarSdk.xdr.ScVal.scvU32(levelName[level]);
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
        .setTimeout(60)
        .build();
      const prepared = await server.prepareTransaction(tx);
      prepared.sign(verifierKey);
      const sent = await server.sendTransaction(prepared);
      if (sent.status === "ERROR") throw new Error("sendTransaction returned ERROR");
      const hash = sent.hash;
      for (let i = 0; i < 30; i++) {
        await new Promise((r) => setTimeout(r, 1000));
        const res = await server.getTransaction(hash);
        if (res.status === "SUCCESS") return hash;
        if (res.status === "FAILED") throw new Error("record transaction failed");
      }
      return hash;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.warn(`[proofmark] on-chain record skipped: ${msg}`);
      return null;
    }
  }

  /** Reads are allowed on mainnet (read-only lookups); writes only on the configured network. */
  private assertNetwork(network: string, write = false) {
    const expected = env().STELLAR_NETWORK;
    if (network !== expected && !(network === "mainnet" && !write)) {
      throw new ApiError(400, "BAD_REQUEST", `Only ${expected} is supported.`);
    }
  }

  private wrapRpcError(e: unknown): ApiError {
    const msg = e instanceof Error ? e.message : String(e);
    if (/timeout|ECONN|fetch failed|ENOTFOUND|503|429/i.test(msg)) {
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
    // ignore
  }
  return null;
}
