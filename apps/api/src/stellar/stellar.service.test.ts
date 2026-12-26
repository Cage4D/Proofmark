import * as StellarSdk from "@stellar/stellar-sdk";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StellarService } from "./stellar.service";

const CONTRACT_A = "CDXPAUTMKN7PARJFOW6IV3LR4HMUEQ4OEG6WJOOOXRN2TI4V7NR4FV7O";
const CONTRACT_B = "CCTIR3HAHSDKH4LMQJVHFNGFIIF2IJ7CHGZTC3P5AMRM2LRURIJIO4ZJ";
const WASM_HASH = "e866b14224b24cfe0e39aaee0c8663d01160eeec4d12143057e6d77763e384f6";
const SOURCE_ACCOUNT = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";
const TESTNET_PASSPHRASE = "Test SDF Network ; September 2015";

function makeInstanceEntry(executable: StellarSdk.xdr.ContractExecutable) {
  return {
    val: StellarSdk.xdr.LedgerEntryData.contractData(
      new StellarSdk.xdr.ContractDataEntry({
        ext: new StellarSdk.xdr.ExtensionPoint(0),
        contract: new StellarSdk.Address(CONTRACT_A).toScAddress(),
        key: StellarSdk.xdr.ScVal.scvLedgerKeyContractInstance(),
        durability: StellarSdk.xdr.ContractDataDurability.persistent(),
        val: StellarSdk.xdr.ScVal.scvContractInstance(
          new StellarSdk.xdr.ScContractInstance({ executable, storage: null }),
        ),
      }),
    ),
  };
}

function makeCodeEntry(bytes: Buffer) {
  return {
    val: StellarSdk.xdr.LedgerEntryData.contractCode(
      new StellarSdk.xdr.ContractCodeEntry({
        ext: StellarSdk.xdr.ContractCodeEntryExt.fromXDR(Buffer.alloc(4)),
        hash: Buffer.from(WASM_HASH, "hex"),
        code: bytes,
      }),
    ),
  };
}

describe("StellarService", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("reads a Wasm contract executable hash from ledger entries", async () => {
    vi.spyOn(StellarSdk.rpc.Server.prototype, "getLedgerEntries").mockResolvedValue({
      entries: [makeInstanceEntry(StellarSdk.xdr.ContractExecutable.contractExecutableWasm(Buffer.from(WASM_HASH, "hex")))],
    } as unknown as Awaited<ReturnType<StellarSdk.rpc.Server["getLedgerEntries"]>>);

    const svc = new StellarService();
    const res = await svc.getContractWasmHash("testnet", CONTRACT_A);
    expect(res).toEqual({ wasmHash: WASM_HASH, isBuiltIn: false });
  });

  it("identifies a Stellar Asset Contract as built-in with null wasmHash", async () => {
    vi.spyOn(StellarSdk.rpc.Server.prototype, "getLedgerEntries").mockResolvedValue({
      entries: [makeInstanceEntry(StellarSdk.xdr.ContractExecutable.contractExecutableStellarAsset())],
    } as unknown as Awaited<ReturnType<StellarSdk.rpc.Server["getLedgerEntries"]>>);

    const svc = new StellarService();
    const res = await svc.getContractWasmHash("testnet", CONTRACT_B);
    expect(res).toEqual({ wasmHash: null, isBuiltIn: true });
  });

  it("throws 404 when a contract instance is not on-chain", async () => {
    vi.spyOn(StellarSdk.rpc.Server.prototype, "getLedgerEntries").mockResolvedValue({
      entries: [],
    } as unknown as Awaited<ReturnType<StellarSdk.rpc.Server["getLedgerEntries"]>>);

    const svc = new StellarService();
    await expect(svc.getContractWasmHash("testnet", CONTRACT_A)).rejects.toMatchObject({
      status: 404,
      code: "NOT_FOUND",
    });
  });

  it("reads Wasm bytecode from ContractCode ledger entry and throws 404 when missing", async () => {
    const wasmBytes = Buffer.from([0x00, 0x61, 0x73, 0x6d, 1, 0, 0, 0]);
    const spy = vi
      .spyOn(StellarSdk.rpc.Server.prototype, "getLedgerEntries")
      .mockResolvedValueOnce({
        entries: [makeCodeEntry(wasmBytes)],
      } as unknown as Awaited<ReturnType<StellarSdk.rpc.Server["getLedgerEntries"]>>)
      .mockResolvedValueOnce({
        entries: [],
      } as unknown as Awaited<ReturnType<StellarSdk.rpc.Server["getLedgerEntries"]>>);

    const svc = new StellarService();
    expect(await svc.getWasmBytes("testnet", WASM_HASH)).toEqual(wasmBytes);
    await expect(svc.getWasmBytes("testnet", WASM_HASH)).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("wraps transient RPC errors as 503 RPC_DOWN", async () => {
    vi.spyOn(StellarSdk.rpc.Server.prototype, "getLedgerEntries").mockRejectedValue(
      new Error("fetch failed: ECONNREFUSED"),
    );

    const svc = new StellarService();
    await expect(svc.getContractWasmHash("testnet", CONTRACT_A)).rejects.toMatchObject({
      status: 503,
      code: "RPC_DOWN",
    });
  });

  it("rejects non-InvokeHostFunction transactions in simulateFootprint with 400 NO_CONTRACT_CALL", async () => {
    const account = new StellarSdk.Account(SOURCE_ACCOUNT, "0");
    const paymentTx = new StellarSdk.TransactionBuilder(account, {
      fee: StellarSdk.BASE_FEE,
      networkPassphrase: TESTNET_PASSPHRASE,
    })
      .addOperation(
        StellarSdk.Operation.payment({
          destination: SOURCE_ACCOUNT,
          asset: StellarSdk.Asset.native(),
          amount: "1",
        }),
      )
      .setTimeout(30)
      .build();

    const svc = new StellarService();
    await expect(svc.simulateFootprint(paymentTx.toXDR())).rejects.toMatchObject({
      status: 400,
      code: "NO_CONTRACT_CALL",
    });
  });

  it("puts the invoked contract first, and picks out a payment the call doesn't name", async () => {
    const account = new StellarSdk.Account(SOURCE_ACCOUNT, "0");
    const contract = new StellarSdk.Contract(CONTRACT_A);
    const invokeTx = new StellarSdk.TransactionBuilder(account, {
      fee: StellarSdk.BASE_FEE,
      networkPassphrase: TESTNET_PASSPHRASE,
    })
      .addOperation(contract.call("balance", new StellarSdk.Address(SOURCE_ACCOUNT).toScVal()))
      .setTimeout(30)
      .build();

    const keyB = StellarSdk.xdr.LedgerKey.contractData(
      new StellarSdk.xdr.LedgerKeyContractData({
        contract: new StellarSdk.Address(CONTRACT_B).toScAddress(),
        key: StellarSdk.xdr.ScVal.scvLedgerKeyContractInstance(),
        durability: StellarSdk.xdr.ContractDataDurability.persistent(),
      }),
    );
    const keyA = StellarSdk.xdr.LedgerKey.contractData(
      new StellarSdk.xdr.LedgerKeyContractData({
        contract: new StellarSdk.Address(CONTRACT_A).toScAddress(),
        key: StellarSdk.xdr.ScVal.scvLedgerKeyContractInstance(),
        durability: StellarSdk.xdr.ContractDataDurability.persistent(),
      }),
    );

    const stranger = StellarSdk.Keypair.random().publicKey();
    const pays = (to: string) =>
      new StellarSdk.xdr.DiagnosticEvent({
        inSuccessfulContractCall: true,
        event: new StellarSdk.xdr.ContractEvent({
          ext: new StellarSdk.xdr.ExtensionPoint(0),
          contractId: StellarSdk.StrKey.decodeContract(StellarSdk.Asset.native().contractId(TESTNET_PASSPHRASE)) as never,
          type: StellarSdk.xdr.ContractEventType.contract(),
          body: new StellarSdk.xdr.ContractEventBody(0, new StellarSdk.xdr.ContractEventV0({
            topics: [
              StellarSdk.nativeToScVal("transfer", { type: "symbol" }),
              new StellarSdk.Address(SOURCE_ACCOUNT).toScVal(),
              new StellarSdk.Address(to).toScVal(),
              StellarSdk.nativeToScVal("native"),
            ],
            data: StellarSdk.nativeToScVal(10_000_000n, { type: "i128" }),
          })),
        }),
      });

    vi.spyOn(StellarSdk.rpc.Server.prototype, "simulateTransaction").mockResolvedValue({
      events: [pays(CONTRACT_A), pays(stranger)],
      transactionData: {
        build: () => ({
          resources: () => ({
            footprint: () => ({
              readOnly: () => [keyB],
              readWrite: () => [keyA],
            }),
          }),
        }),
      },
    } as unknown as Awaited<ReturnType<StellarSdk.rpc.Server["simulateTransaction"]>>);

    const svc = new StellarService();
    vi.spyOn(svc, "getContractWasmHash").mockImplementation(async (_net, id) =>
      id === CONTRACT_A ? { wasmHash: WASM_HASH, isBuiltIn: false } : { wasmHash: null, isBuiltIn: true },
    );

    const { contracts, moves, unexpected } = await svc.simulateFootprint(invokeTx.toXDR());
    expect(moves).toHaveLength(2);
    expect(unexpected).toEqual([{ asset: "XLM", issuer: null, amount: "1", from: SOURCE_ACCOUNT, to: stranger }]);
    expect(contracts).toEqual([
      { contractId: CONTRACT_A, wasmHash: WASM_HASH, isBuiltIn: false },
      { contractId: CONTRACT_B, wasmHash: null, isBuiltIn: true },
    ]);
  });

  it("uses the requested network (including mainnet) in simulateFootprint", async () => {
    const mainnetPassphrase = "Public Global Stellar Network ; September 2015";
    const account = new StellarSdk.Account(SOURCE_ACCOUNT, "0");
    const contract = new StellarSdk.Contract(CONTRACT_A);
    const invokeTx = new StellarSdk.TransactionBuilder(account, {
      fee: StellarSdk.BASE_FEE,
      networkPassphrase: mainnetPassphrase,
    })
      .addOperation(contract.call("balance", new StellarSdk.Address(SOURCE_ACCOUNT).toScVal()))
      .setTimeout(30)
      .build();

    const keyA = StellarSdk.xdr.LedgerKey.contractData(
      new StellarSdk.xdr.LedgerKeyContractData({
        contract: new StellarSdk.Address(CONTRACT_A).toScAddress(),
        key: StellarSdk.xdr.ScVal.scvLedgerKeyContractInstance(),
        durability: StellarSdk.xdr.ContractDataDurability.persistent(),
      }),
    );

    vi.spyOn(StellarSdk.rpc.Server.prototype, "simulateTransaction").mockResolvedValue({
      transactionData: {
        build: () => ({
          resources: () => ({
            footprint: () => ({
              readOnly: () => [keyA],
              readWrite: () => [],
            }),
          }),
        }),
      },
    } as unknown as Awaited<ReturnType<StellarSdk.rpc.Server["simulateTransaction"]>>);

    const svc = new StellarService();
    const getHashSpy = vi
      .spyOn(svc, "getContractWasmHash")
      .mockResolvedValue({ wasmHash: WASM_HASH, isBuiltIn: false });

    const { contracts } = await svc.simulateFootprint(invokeTx.toXDR(), "mainnet");
    expect(getHashSpy).toHaveBeenCalledWith("mainnet", CONTRACT_A);
    expect(contracts).toEqual([{ contractId: CONTRACT_A, wasmHash: WASM_HASH, isBuiltIn: false }]);
  });

  it("asks the next mainnet server when the first one is busy, and asks the same one twice on testnet", async () => {
    const read = vi
      .spyOn(StellarSdk.rpc.Server.prototype, "getLedgerEntries")
      .mockRejectedValueOnce(new Error("429"))
      .mockResolvedValueOnce({
        entries: [makeInstanceEntry(StellarSdk.xdr.ContractExecutable.contractExecutableStellarAsset())],
        latestLedger: 1,
      } as unknown as StellarSdk.rpc.Api.GetLedgerEntriesResponse);
    const svc = new StellarService();
    await expect(svc.getContractWasmHash("mainnet", CONTRACT_A)).resolves.toEqual({ wasmHash: null, isBuiltIn: true });
    expect(read).toHaveBeenCalledTimes(2);

    read.mockReset().mockRejectedValue(new Error("429"));
    await expect(svc.getContractWasmHash("testnet", CONTRACT_A)).rejects.toMatchObject({ status: 503 });
    expect(read).toHaveBeenCalledTimes(2);
    const asked = read.mock.contexts.map((server) => String((server as StellarSdk.rpc.Server).serverURL));
    expect(new Set(asked).size).toBe(1);
    expect(asked[0]).toContain("testnet");
  });

  it("resolves a Registry name when fetch_contract_id simulation succeeds", async () => {
    vi.spyOn(StellarSdk.rpc.Server.prototype, "simulateTransaction").mockResolvedValue({
      result: { retval: StellarSdk.nativeToScVal(CONTRACT_A, { type: "string" }) },
    } as unknown as Awaited<ReturnType<StellarSdk.rpc.Server["simulateTransaction"]>>);

    const svc = new StellarService();
    const hit = await svc.registryLookup("orbit-vault");
    expect(hit).toEqual({ contractId: CONTRACT_A });
  });

  it("answers 400, not an outage, when the transaction can't be read", async () => {
    await expect(new StellarService().simulateFootprint("AAAA")).rejects.toMatchObject({ status: 400, code: "INVALID_TX" });
  });

  it("turns a simulation failure into a sentence and keeps the raw text in details", async () => {
    const raw = 'HostError: Error(Contract, #10)\n\nEvent log (newest first): ["balance is not sufficient"]';
    vi.spyOn(StellarSdk.rpc.Server.prototype, "simulateTransaction").mockResolvedValue({
      error: raw,
    } as unknown as Awaited<ReturnType<StellarSdk.rpc.Server["simulateTransaction"]>>);
    const tx = new StellarSdk.TransactionBuilder(new StellarSdk.Account(SOURCE_ACCOUNT, "0"), {
      fee: StellarSdk.BASE_FEE,
      networkPassphrase: TESTNET_PASSPHRASE,
    })
      .addOperation(new StellarSdk.Contract(CONTRACT_A).call("deposit"))
      .setTimeout(30)
      .build();

    await expect(new StellarService().simulateFootprint(tx.toXDR())).rejects.toMatchObject({
      status: 422,
      message: "Stellar refused this transaction in a test run: there isn't enough balance.",
      details: { cause: raw },
    });
  });
});
