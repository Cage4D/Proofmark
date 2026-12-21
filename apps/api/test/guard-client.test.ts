import { afterEach, describe, expect, it, vi } from "vitest";
import { inspectTransaction, shouldBlock, type GuardResult } from "../../../packages/guard/src/index";

const SAMPLE_RESULT: GuardResult = {
  inspectionId: "insp_1",
  network: "testnet",
  decision: "WARN",
  summary: "1 contract(s) in this transaction have no build proof.",
  contracts: [
    {
      contractId: "C" + "A".repeat(55),
      wasmHash: "a".repeat(64),
      level: "NONE",
      label: "Not verified",
      reason: "No build proof found for this code.",
      isBuiltIn: false,
    },
  ],
  blockedBy: ["C" + "A".repeat(55)],
  checkedAt: "2026-12-20T12:00:00.000Z",
  unsignedTxXdrHash: "b".repeat(64),
};

describe("@proofmark/guard", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("posts the unsigned transaction XDR and returns the parsed GuardResult", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ data: SAMPLE_RESULT }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await inspectTransaction("AAAA", {
      network: "testnet",
      apiBase: "http://127.0.0.1:4000",
      sourceAccount: "G" + "A".repeat(55),
      demoLabel: "copycat",
    });

    expect(result).toEqual(SAMPLE_RESULT);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:4000/v1/guard/inspect",
      expect.objectContaining({
        method: "POST",
        headers: { "content-type": "application/json" },
      }),
    );
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body).toEqual({
      unsignedTxXdr: "AAAA",
      network: "testnet",
      sourceAccount: "G" + "A".repeat(55),
      demoLabel: "copycat",
    });
  });

  it("surfaces the API error message on non-OK responses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 422,
        json: async () => ({ error: { code: "INVALID_TX", message: "Simulation failed." } }),
      }),
    );

    await expect(
      inspectTransaction("BAD", { network: "testnet", apiBase: "http://127.0.0.1:4000" }),
    ).rejects.toThrow("Simulation failed.");
  });

  it("falls back to HTTP status when error payload is not JSON", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
        json: async () => {
          throw new Error("not json");
        },
      }),
    );

    await expect(
      inspectTransaction("AAAA", { network: "testnet", apiBase: "http://127.0.0.1:4000" }),
    ).rejects.toThrow("Inspect failed (503)");
  });

  it("throws when the server returns a malformed response shape", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ data: { unexpected: true } }),
      }),
    );

    await expect(
      inspectTransaction("AAAA", { network: "testnet", apiBase: "http://127.0.0.1:4000" }),
    ).rejects.toThrow("Unexpected response from server.");
  });

  it("shouldBlock returns true only for BLOCK decisions", () => {
    expect(shouldBlock({ ...SAMPLE_RESULT, decision: "BLOCK" })).toBe(true);
    expect(shouldBlock({ ...SAMPLE_RESULT, decision: "WARN" })).toBe(false);
    expect(shouldBlock({ ...SAMPLE_RESULT, decision: "OK" })).toBe(false);
  });
});
