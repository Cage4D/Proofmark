import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const HASH = "a".repeat(64);
const ID = `C${"A".repeat(55)}`;
const health = { data: { ok: true, network: "testnet", time: "2026-12-26T00:00:00Z" } };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const hostPage = () => new Response("<h1>Service starting</h1>", { status: 503 });

/** A fresh copy each time, because the module remembers whether the server is awake. */
async function load(answer: (path: string, init?: RequestInit) => Response) {
  vi.resetModules();
  const calls: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const path = new URL(url, "http://api.test").pathname + new URL(url, "http://api.test").search;
    calls.push(`${init?.method ?? "GET"} ${path}`);
    return answer(path, init);
  }));
  return { ...(await import("./api")), calls };
}

describe("the API client", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it("waits for a sleeping server instead of failing", async () => {
    let asleep = 2;
    const { api, calls } = await load(() => (asleep-- > 0 ? hostPage() : json(health)));
    const answer = api.health();
    await vi.runAllTimersAsync();
    await expect(answer).resolves.toMatchObject({ ok: true });
    expect(calls).toHaveLength(3);
  });

  it("wakes the server first and then sends a write only once, even when it fails", async () => {
    const { api, calls } = await load((path) => (path === "/v1/health" ? json(health) : hostPage()));
    const failed = expect(api.demoFund("GABC")).rejects.toMatchObject({ code: "UNREACHABLE" });
    await vi.runAllTimersAsync();
    await failed;
    expect(calls).toEqual(["GET /v1/health", "POST /v1/demo/fund"]);
  });

  it("passes on the API's own words for an error, without trying again", async () => {
    const { api, calls } = await load(() => json({ error: { code: "RATE_LIMITED", message: "Try again in a minute." } }, 429));
    await expect(api.getStats()).rejects.toMatchObject({ status: 429, code: "RATE_LIMITED", message: "Try again in a minute." });
    expect(calls).toHaveLength(1);
  });

  it("refuses an answer in a shape it doesn't know", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { api } = await load(() => json({ data: { codesChecked: "lots" } }));
    await expect(api.getStats()).rejects.toMatchObject({ message: "Unexpected response from server." });
  });

  it("looks for a contract on mainnet when testnet doesn't have it", async () => {
    const { api, calls } = await load((path) =>
      path.includes("network=mainnet")
        ? json({ data: { kind: "contract", network: "mainnet", contractId: ID } })
        : json({ error: { code: "NOT_FOUND", message: "Not found." } }, 404));
    await expect(api.lookupAnywhere(ID)).resolves.toMatchObject({ network: "mainnet", contractId: ID });
    expect(calls).toHaveLength(2);
  });

  it("doesn't look up a name on mainnet, where the API reads no Registry", async () => {
    const { api, calls } = await load(() => json({ data: { kind: "not_found", network: "testnet" } }));
    await expect(api.lookupAnywhere("orbit-vault")).resolves.toMatchObject({ kind: "not_found" });
    expect(calls).toHaveLength(1);
  });

  it("opens a code fingerprint on the network where a contract runs it", async () => {
    const wasm = (contracts: unknown[]) => json({
      data: {
        wasm: { hash: HASH, sizeBytes: 1, sourceRepo: null, homeDomain: null, gitCommit: null, build: null, attestation: null },
        verdict: { level: "NONE", label: "Not verified", reason: "No build proof found for this code.", checkedAt: "2026-12-26T00:00:00Z", staleness: "fresh" },
        checks: [],
        contracts,
      },
    });
    const onMainnet = { id: ID, network: "mainnet", wasmHash: HASH, displayName: null, registry: null, isBuiltIn: false };
    const { api } = await load((path) =>
      path.startsWith("/v1/lookup")
        ? json({ data: { kind: "wasm", network: "testnet", wasmHash: HASH } })
        : wasm(path.includes("/mainnet/") ? [onMainnet] : []));
    await expect(api.lookupAnywhere(HASH)).resolves.toMatchObject({ kind: "wasm", network: "mainnet" });
  });
});
