import { DemoConfigResponse } from "@proofmark/shared";
import * as StellarSdk from "@stellar/stellar-sdk";
import { afterEach, describe, expect, it, vi } from "vitest";

const issuer = vi.hoisted(() => ({ secret: "" }));
vi.mock("../config", () => ({
  env: () => ({
    get DEMO_ISSUER_SECRET() {
      return issuer.secret;
    },
    STELLAR_NETWORK_PASSPHRASE: "Test SDF Network ; September 2015",
    STELLAR_NETWORK: "testnet",
    STELLAR_RPC_URL: "https://soroban-testnet.stellar.org",
    HORIZON_URL: "https://horizon-testnet.stellar.org",
    DEMO_VAULT_ID: "C-vault",
    DEMO_COPYCAT_ID: "C-copycat",
    DEMO_TOKEN_ID: "C-token",
  }),
}));

import { DemoService } from "./demo.service";

describe("DemoService.getConfig", () => {
  it("matches the shape the web app reads, including Demo USDC", () => {
    const { data } = DemoConfigResponse.parse({ data: new DemoService().getConfig() });

    expect(data.contracts.real.contractId).toBe("C-vault");
    expect(data.contracts.copycat.contractId).toBe("C-copycat");
    expect(data.contracts.usdc.contractId).toBe("C-token");
  });
});

describe("DemoService.fund", () => {
  const visitor = StellarSdk.Keypair.random().publicKey();
  const refusedWith = (code: string) => ({ response: { data: { extras: { result_codes: { transaction: code } } } } });

  function setUp() {
    const key = StellarSdk.Keypair.random();
    issuer.secret = key.secret();
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ balances: [] }), { status: 200 })));
    vi.spyOn(StellarSdk.Horizon.Server.prototype, "loadAccount").mockImplementation(
      async () => new StellarSdk.Account(key.publicKey(), "1") as unknown as StellarSdk.Horizon.AccountResponse,
    );
    return vi.spyOn(StellarSdk.Horizon.Server.prototype, "submitTransaction");
  }

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("sends the payment again when another transaction took the sequence number", async () => {
    const submit = setUp()
      .mockRejectedValueOnce(refusedWith("tx_bad_seq"))
      .mockResolvedValueOnce({ successful: true } as StellarSdk.Horizon.HorizonApi.SubmitTransactionResponse);
    const funded = new DemoService().fund(visitor);
    await vi.runAllTimersAsync();
    await expect(funded).resolves.toMatchObject({ accountId: visitor });
    expect(submit).toHaveBeenCalledTimes(2);
  });

  it("doesn't pay twice when the first answer was a different refusal", async () => {
    const submit = setUp().mockRejectedValue(refusedWith("tx_insufficient_balance"));
    const funded = expect(new DemoService().fund(visitor)).rejects.toMatchObject({ status: 503 });
    await vi.runAllTimersAsync();
    await funded;
    expect(submit).toHaveBeenCalledOnce();
  });
});
