import { createHash } from "node:crypto";
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import type { GuardResult as SharedResult } from "@proofmark/shared";
import { GuardError, guardedSign, guardSigner, inspectTransaction, NotSignedError, shouldBlock, type Decision, type GuardResult, type Level } from "./index";

const XDR = "AAAAAgAAAAA=";
const OPTS = { network: "testnet", apiBase: "https://api.example" } as const;

function answer(decision: Decision, level: Level, over: Partial<GuardResult> = {}): GuardResult {
  return {
    inspectionId: "i1",
    network: "testnet",
    decision,
    summary: "A sentence.",
    contracts: [{ contractId: "C1", wasmHash: null, level, label: "Label", reason: "Reason.", isBuiltIn: false }],
    blockedBy: [],
    checkedAt: new Date(0).toISOString(),
    unsignedTxXdrHash: createHash("sha256").update(XDR).digest("hex"),
    ...over,
  };
}

function respond(body: unknown, status = 200) {
  const fetch = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}
afterEach(() => vi.unstubAllGlobals());

describe("inspectTransaction", () => {
  it("returns the API's answer, and tolerates a slash at the end of the base URL", async () => {
    const fetch = respond({ data: answer("OK", "MATCHED") });
    await expect(inspectTransaction(XDR, { ...OPTS, apiBase: "https://api.example/" })).resolves.toMatchObject({ decision: "OK" });
    expect(fetch).toHaveBeenCalledWith("https://api.example/v1/guard/inspect", expect.anything());
  });

  it("passes on the API's plain message", async () => {
    respond({ error: { code: "INVALID_TX", message: "We couldn't read this transaction." } }, 400);
    await expect(inspectTransaction(XDR, OPTS)).rejects.toMatchObject({ code: "INVALID_TX", message: "We couldn't read this transaction." });
  });

  it.each([
    ["an OK for a transaction with unproven code", answer("OK", "NONE")],
    ["a WARN for code that doesn't match its source", answer("WARN", "MISMATCH")],
    ["an OK when money goes to an unnamed address", answer("OK", "MATCHED", { unexpected: [{ asset: "XLM", issuer: null, amount: "1", from: "G1", to: "G2" }] })],
    ["an OK with no contracts", answer("OK", "MATCHED", { contracts: [] })],
    ["an answer about another transaction", answer("OK", "MATCHED", { unsignedTxXdrHash: "00" })],
    ["an answer about another network", answer("OK", "MATCHED", { network: "mainnet" })],
    ["something that isn't an answer", { hello: "world" }],
  ])("refuses %s", async (_name, data) => {
    respond({ data });
    await expect(inspectTransaction(XDR, OPTS)).rejects.toBeInstanceOf(GuardError);
  });

  it("throws when nothing answers", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    await expect(inspectTransaction(XDR, OPTS)).rejects.toMatchObject({ code: "UNREACHABLE" });
  });
});

it("sends the transaction and nothing but the options it was given", async () => {
  const fetch = respond({ data: answer("OK", "MATCHED") });
  await inspectTransaction(XDR, { ...OPTS, sourceAccount: "GABC", demoLabel: "copycat" });
  const [, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
  expect(JSON.parse(String(init.body))).toEqual({ unsignedTxXdr: XDR, network: "testnet", sourceAccount: "GABC", demoLabel: "copycat" });
});

it("throws when an error page comes back instead of JSON", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("<h1>Bad gateway</h1>", { status: 502 })));
  await expect(inspectTransaction(XDR, OPTS)).rejects.toBeInstanceOf(GuardError);
});

it("shouldBlock is true only for a BLOCK", () => {
  expect(["OK", "WARN", "BLOCK"].map((d) => shouldBlock({ ...answer("OK", "MATCHED"), decision: d as Decision }))).toEqual([false, false, true]);
});

describe("guardedSign", () => {
  const run = (accept: boolean) => {
    const sign = vi.fn(() => "signed");
    const onWarning = vi.fn(() => accept);
    return { sign, onWarning, result: guardedSign(XDR, { ...OPTS, sign, onWarning }) };
  };

  it("signs an OK without asking", async () => {
    respond({ data: answer("OK", "MATCHED") });
    const { result, onWarning } = run(false);
    await expect(result).resolves.toBe("signed");
    expect(onWarning).not.toHaveBeenCalled();
  });

  it("signs a WARN only when the person accepts it", async () => {
    respond({ data: answer("WARN", "NONE") });
    await expect(run(true).result).resolves.toBe("signed");
    const refused = run(false);
    await expect(refused.result).rejects.toBeInstanceOf(NotSignedError);
    expect(refused.sign).not.toHaveBeenCalled();
  });

  it("never signs a BLOCK, even if accepted", async () => {
    respond({ data: answer("BLOCK", "MISMATCH") });
    const { result, sign, onWarning } = run(true);
    await expect(result).rejects.toBeInstanceOf(NotSignedError);
    expect(onWarning).toHaveBeenCalledOnce();
    expect(sign).not.toHaveBeenCalled();
  });

  it("doesn't sign when the check fails", async () => {
    respond({}, 503);
    const { result, sign } = run(true);
    await expect(result).rejects.toBeInstanceOf(GuardError);
    expect(sign).not.toHaveBeenCalled();
  });
});

it("keeps the same shape as the API's schema", () => {
  expectTypeOf<SharedResult>().toExtend<GuardResult>();
});

describe("a transaction that calls no contract", () => {
  const refused = { error: { code: "NO_CONTRACT_CALL", message: "This transaction has none." } };

  it("is only signed when the app says so", async () => {
    const sign = vi.fn(async () => "signed");
    const opts = { ...OPTS, sign, onWarning: () => true };
    respond(refused, 400);
    await expect(guardedSign(XDR, opts)).rejects.toMatchObject({ code: "NO_CONTRACT_CALL" });
    respond(refused, 400);
    await expect(guardedSign(XDR, { ...opts, onNoContract: () => false })).rejects.toBeInstanceOf(GuardError);
    expect(sign).not.toHaveBeenCalled();
    respond(refused, 400);
    await expect(guardedSign(XDR, { ...opts, onNoContract: () => true })).resolves.toBe("signed");
  });

  it("doesn't let any other failure through", async () => {
    respond({ error: { code: "RPC_DOWN", message: "Down." } }, 503);
    const sign = vi.fn();
    await expect(guardedSign(XDR, { ...OPTS, sign, onWarning: () => true, onNoContract: () => true })).rejects.toBeInstanceOf(GuardError);
    expect(sign).not.toHaveBeenCalled();
  });
});

describe("guardSigner", () => {
  const TESTNET = { networkPassphrase: "Test SDF Network ; September 2015", address: "G1" };

  it("keeps the wallet function's shape and passes its options on", async () => {
    const wallet = vi.fn(async (xdr: string, _options?: typeof TESTNET) => ({ signedTxXdr: `${xdr}!` }));
    respond({ data: answer("OK", "MATCHED") });
    const sign = guardSigner(wallet, { apiBase: OPTS.apiBase, onWarning: () => false });
    await expect(sign(XDR, TESTNET)).resolves.toEqual({ signedTxXdr: `${XDR}!` });
    expect(wallet).toHaveBeenCalledWith(XDR, TESTNET);
  });

  it("never reaches the wallet after a refused warning or on an unknown network", async () => {
    const wallet = vi.fn();
    const sign = guardSigner(wallet, { apiBase: OPTS.apiBase, onWarning: () => false });
    respond({ data: answer("WARN", "NONE") });
    await expect(sign(XDR, TESTNET)).rejects.toBeInstanceOf(NotSignedError);
    await expect(sign(XDR, { ...TESTNET, networkPassphrase: "Other" })).rejects.toMatchObject({ code: "UNKNOWN_NETWORK" });
    await expect(sign(XDR)).rejects.toMatchObject({ code: "UNKNOWN_NETWORK" });
    expect(wallet).not.toHaveBeenCalled();
  });
});
