import * as StellarSdk from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { namedAddresses, readTokenMoves, unexpectedMoves } from "./token-moves";

const { xdr, nativeToScVal } = StellarSdk;
const PASSPHRASE = StellarSdk.Networks.TESTNET;
const ISSUER = StellarSdk.Keypair.random().publicKey();
const PERSON = StellarSdk.Keypair.random().publicKey();
const VAULT = StellarSdk.StrKey.encodeContract(Buffer.alloc(32, 7));
const USDC = new StellarSdk.Asset("USDC", ISSUER);
const USDC_ID = USDC.contractId(PASSPHRASE);

const address = (id: string) => new StellarSdk.Address(id).toScVal();
const symbol = (s: string) => nativeToScVal(s, { type: "symbol" });
const amount = (n: bigint) => nativeToScVal(n, { type: "i128" });
const rawId = (id: string) => StellarSdk.StrKey.decodeContract(id);

function event(type: "contract" | "diagnostic", contractId: string | null, topics: StellarSdk.xdr.ScVal[], data: StellarSdk.xdr.ScVal, ok = true) {
  return new xdr.DiagnosticEvent({
    inSuccessfulContractCall: ok,
    event: new xdr.ContractEvent({
      ext: new xdr.ExtensionPoint(0),
      contractId: contractId ? (rawId(contractId) as never) : null,
      type: xdr.ContractEventType[type](),
      body: new xdr.ContractEventBody(0, new xdr.ContractEventV0({ topics, data })),
    }),
  });
}

const transfer = (contractId: string, name: string, units: bigint, ok?: boolean) =>
  event("contract", contractId, [symbol("transfer"), address(PERSON), address(VAULT), nativeToScVal(name)], amount(units), ok);
const usdcName = `USDC:${ISSUER}`;

describe("readTokenMoves", () => {
  it("shows a deposit that also pays someone else, even when that someone is the issuer", () => {
    const call = event(
      "diagnostic",
      VAULT,
      [symbol("fn_call"), nativeToScVal(rawId(USDC_ID)), symbol("transfer")],
      xdr.ScVal.scvVec([address(PERSON), address(ISSUER), amount(1_000_000n)]),
    );
    const burn = event("contract", USDC_ID, [symbol("burn"), address(PERSON), nativeToScVal(usdcName)], amount(1_000_000n));

    expect(readTokenMoves([transfer(USDC_ID, usdcName, 99_000_000n), call, burn], PASSPHRASE)).toEqual([
      { asset: "USDC", issuer: ISSUER, amount: "9.9", from: PERSON, to: VAULT },
      { asset: "USDC", issuer: ISSUER, amount: "0.1", from: PERSON, to: ISSUER },
    ]);
  });

  it("reads XLM and whole amounts", () => {
    const native = StellarSdk.Asset.native().contractId(PASSPHRASE);
    expect(readTokenMoves([transfer(native, "native", 50_000_000n)], PASSPHRASE)).toEqual([
      { asset: "XLM", issuer: null, amount: "5", from: PERSON, to: VAULT },
    ]);
  });

  it("ignores a custom token that names a real asset, and calls that were rolled back", () => {
    expect(readTokenMoves([transfer(VAULT, usdcName, 1n), transfer(USDC_ID, usdcName, 1n, false)], PASSPHRASE)).toEqual([]);
  });
});

describe("unexpectedMoves", () => {
  const FEE = StellarSdk.Keypair.random().publicKey();
  const pays = (to: string | null, from = PERSON) => ({ asset: "USDC", issuer: ISSUER, amount: "0.1", from, to });

  it("catches a skim, whether it comes from the person or from the contract they paid", () => {
    const skims = [pays(FEE), pays(FEE, VAULT)];
    expect(unexpectedMoves([pays(VAULT), ...skims], [PERSON, VAULT])).toEqual(skims);
  });

  it("accepts the signer, the contracts that run, destroyed tokens and a named account in its muxed form", () => {
    const muxed = new StellarSdk.MuxedAccount(new StellarSdk.Account(FEE, "0"), "42").accountId();
    expect(unexpectedMoves([pays(PERSON), pays(VAULT), pays(null), pays(FEE)], [PERSON, VAULT, muxed])).toEqual([]);
  });

  it("finds addresses nested in the call's arguments", () => {
    const request = xdr.ScVal.scvMap([new xdr.ScMapEntry({ key: symbol("to"), val: address(FEE) })]);
    expect(namedAddresses([amount(1n), xdr.ScVal.scvVec([request]), address(PERSON)])).toEqual([FEE, PERSON]);
  });
});
