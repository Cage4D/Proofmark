import { describe, expect, it, vi } from "vitest";
import { GuardService } from "./guard.service";

describe("GuardService", () => {
  it("returns WARN when a contract has no proof and stores inspection", async () => {
    const create = vi.fn().mockResolvedValue({ id: "insp_1" });
    const prisma: any = { guardInspection: { create, findUnique: vi.fn(), update: vi.fn() } };
    const stellar: any = { simulateFootprint: vi.fn().mockResolvedValue([
      { contractId: "C" + "A".repeat(55), wasmHash: "b".repeat(64), isBuiltIn: false },
      { contractId: "C" + "B".repeat(55), wasmHash: null, isBuiltIn: true },
    ]) };
    const verification: any = { resolveAndEnsureForGuard: vi.fn()
      .mockResolvedValueOnce({ contract: { id: "C" + "A".repeat(55), wasmHash: "b".repeat(64), isBuiltIn: false }, verdict: { level: "NONE", label: "Not verified", reason: "No build proof found for this code." } })
      .mockResolvedValueOnce({ contract: { id: "C" + "B".repeat(55), wasmHash: null, isBuiltIn: true }, verdict: { level: "BUILT_IN", label: "Built into Stellar", reason: "This is Stellar's built-in token contract. It has no custom code." } })
    };

    const svc = new GuardService(prisma, stellar, verification);
    const result = await svc.inspect({ unsignedTxXdr: "AAAA", network: "testnet", demoLabel: "copycat" });

    expect(result.decision).toBe("WARN");
    expect(result.contracts).toHaveLength(2);
    expect(result.inspectionId).toBe("insp_1");
    expect(create).toHaveBeenCalledOnce();
    expect(result.unsignedTxXdrHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("throws NOT_FOUND when marking unknown inspection submitted", async () => {
    const prisma: any = { guardInspection: { create: vi.fn(), findUnique: vi.fn().mockResolvedValue(null), update: vi.fn() } };
    const svc = new GuardService(prisma, { simulateFootprint: vi.fn() } as any, {} as any);
    await expect(svc.markSubmitted("missing", "tx")).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });
  });
});
