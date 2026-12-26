import { describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";

vi.mock("../config", () => ({ env: () => ({ VERDICTS_CONTRACT_ID: "C_NEW", DEMO_VAULT_ID: "" }) }));

import { applyKnownNames, knownContracts } from "./known-contracts";

type Row = { contractId: string; network: string; displayName: string | null };
type Update = { where: { network: string; displayName?: string; contractId: string | { not: string } }; data: { displayName: string } };

function fakePrisma(rows: Row[]) {
  const updateMany = async ({ where, data }: Update) => {
    for (const row of rows) {
      const idMatches = typeof where.contractId === "string" ? row.contractId === where.contractId : row.contractId !== where.contractId.not;
      const nameMatches = where.displayName === undefined || row.displayName === where.displayName;
      if (row.network === where.network && idMatches && nameMatches) row.displayName = data.displayName;
    }
  };
  return { contract: { updateMany } } as unknown as PrismaService;
}

describe("known contracts", () => {
  it("leaves out our own contracts when their IDs aren't configured", () => {
    const names = knownContracts().map((c) => c.name);
    expect(names).toContain("proofmark-verdicts");
    expect(names).not.toContain("orbit-vault");
  });

  it("moves a name to the redeployed contract and marks the old one, however often it runs", async () => {
    const rows: Row[] = [
      { contractId: "C_OLD", network: "testnet", displayName: "proofmark-verdicts" },
      { contractId: "C_NEW", network: "testnet", displayName: null },
      { contractId: "C_OTHER", network: "testnet", displayName: null },
    ];
    await applyKnownNames(fakePrisma(rows));
    await applyKnownNames(fakePrisma(rows));
    expect(rows.map((r) => r.displayName)).toEqual(["proofmark-verdicts-legacy", "proofmark-verdicts", null]);
  });
});
