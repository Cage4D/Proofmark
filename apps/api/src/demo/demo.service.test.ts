import { DemoConfigResponse } from "@proofmark/shared";
import { describe, expect, it, vi } from "vitest";

vi.mock("../config", () => ({
  env: () => ({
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
