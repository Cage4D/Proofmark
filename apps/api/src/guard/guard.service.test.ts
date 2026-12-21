import { describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import type { StellarService } from "../stellar/stellar.service";
import type { VerificationService } from "../verification/verification.service";
import { GuardService } from "./guard.service";

const CONTRACT_A = "C" + "A".repeat(55);
const CONTRACT_B = "C" + "B".repeat(55);
const CONTRACT_C = "C" + "C".repeat(55);

describe("GuardService", () => {
  it("returns WARN when a contract has no proof and stores inspection", async () => {
    const create = vi.fn().mockResolvedValue({ id: "insp_1" });
    const prisma = { guardInspection: { create, findUnique: vi.fn(), update: vi.fn() } } as unknown as PrismaService;
    const stellar = {
      simulateFootprint: vi.fn().mockResolvedValue([
        { contractId: CONTRACT_A, wasmHash: "b".repeat(64), isBuiltIn: false },
        { contractId: CONTRACT_B, wasmHash: null, isBuiltIn: true },
      ]),
    } as unknown as StellarService;
    const verification = {
      resolveAndEnsureForGuard: vi
        .fn()
        .mockResolvedValueOnce({
          contract: { id: CONTRACT_A, wasmHash: "b".repeat(64), isBuiltIn: false },
          verdict: { level: "NONE", label: "Not verified", reason: "No build proof found for this code." },
        })
        .mockResolvedValueOnce({
          contract: { id: CONTRACT_B, wasmHash: null, isBuiltIn: true },
          verdict: {
            level: "BUILT_IN",
            label: "Built into Stellar",
            reason: "This is Stellar's built-in token contract. It has no custom code.",
          },
        }),
    } as unknown as VerificationService;

    const svc = new GuardService(prisma, stellar, verification);
    const result = await svc.inspect({ unsignedTxXdr: "AAAA", network: "testnet", demoLabel: "copycat" });

    expect(result.decision).toBe("WARN");
    expect(result.contracts).toHaveLength(2);
    expect(result.blockedBy).toEqual([CONTRACT_A]);
    expect(result.inspectionId).toBe("insp_1");
    expect(create).toHaveBeenCalledOnce();
    expect(result.unsignedTxXdrHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("returns OK when all touched contracts are verified or built-in", async () => {
    const create = vi.fn().mockResolvedValue({ id: "insp_ok" });
    const prisma = { guardInspection: { create, findUnique: vi.fn(), update: vi.fn() } } as unknown as PrismaService;
    const stellar = {
      simulateFootprint: vi.fn().mockResolvedValue([
        { contractId: CONTRACT_A, wasmHash: "a".repeat(64), isBuiltIn: false },
        { contractId: CONTRACT_B, wasmHash: null, isBuiltIn: true },
      ]),
    } as unknown as StellarService;
    const verification = {
      resolveAndEnsureForGuard: vi
        .fn()
        .mockResolvedValueOnce({
          contract: { id: CONTRACT_A, wasmHash: "a".repeat(64), isBuiltIn: false },
          verdict: { level: "MATCHED", label: "Verified: rebuilt and matched", reason: "Matched." },
        })
        .mockResolvedValueOnce({
          contract: { id: CONTRACT_B, wasmHash: null, isBuiltIn: true },
          verdict: { level: "BUILT_IN", label: "Built into Stellar", reason: "Built-in." },
        }),
    } as unknown as VerificationService;

    const svc = new GuardService(prisma, stellar, verification);
    const result = await svc.inspect({ unsignedTxXdr: "BBBB", network: "testnet" });

    expect(stellar.simulateFootprint).toHaveBeenCalledWith("BBBB", "testnet");
    expect(result.decision).toBe("OK");
    expect(result.blockedBy).toEqual([]);
  });

  it("returns BLOCK on mismatch, keeping invoked contract first and sorting remaining by worst level", async () => {
    const create = vi.fn().mockResolvedValue({ id: "insp_block" });
    const prisma = { guardInspection: { create, findUnique: vi.fn(), update: vi.fn() } } as unknown as PrismaService;
    const stellar = {
      simulateFootprint: vi.fn().mockResolvedValue([
        { contractId: CONTRACT_A, wasmHash: "a".repeat(64), isBuiltIn: false },
        { contractId: CONTRACT_B, wasmHash: null, isBuiltIn: true },
        { contractId: CONTRACT_C, wasmHash: "c".repeat(64), isBuiltIn: false },
      ]),
    } as unknown as StellarService;
    const verification = {
      resolveAndEnsureForGuard: vi
        .fn()
        .mockResolvedValueOnce({
          contract: { id: CONTRACT_A, wasmHash: "a".repeat(64), isBuiltIn: false },
          verdict: { level: "MATCHED", label: "Verified: rebuilt and matched", reason: "Matched." },
        })
        .mockResolvedValueOnce({
          contract: { id: CONTRACT_B, wasmHash: null, isBuiltIn: true },
          verdict: { level: "BUILT_IN", label: "Built into Stellar", reason: "Built-in." },
        })
        .mockResolvedValueOnce({
          contract: { id: CONTRACT_C, wasmHash: "c".repeat(64), isBuiltIn: false },
          verdict: { level: "MISMATCH", label: "Does not match its source", reason: "Mismatch." },
        }),
    } as unknown as VerificationService;

    const svc = new GuardService(prisma, stellar, verification);
    const result = await svc.inspect({ unsignedTxXdr: "CCCC", network: "testnet" });

    expect(result.decision).toBe("BLOCK");
    expect(result.contracts.map((c) => c.contractId)).toEqual([CONTRACT_A, CONTRACT_C, CONTRACT_B]);
    expect(result.blockedBy).toEqual([CONTRACT_C]);
  });

  it("throws 400 INVALID_TX when XDR is empty", async () => {
    const prisma = { guardInspection: { create: vi.fn() } } as unknown as PrismaService;
    const svc = new GuardService(prisma, {} as StellarService, {} as VerificationService);
    await expect(svc.inspect({ unsignedTxXdr: "", network: "testnet" })).rejects.toMatchObject({
      status: 400,
      code: "INVALID_TX",
    });
  });

  it("marks known inspection submitted and throws NOT_FOUND for unknown inspection", async () => {
    const update = vi.fn().mockResolvedValue({});
    const findUnique = vi.fn().mockResolvedValueOnce({ id: "insp_1" }).mockResolvedValueOnce(null);
    const prisma = { guardInspection: { create: vi.fn(), findUnique, update } } as unknown as PrismaService;
    const svc = new GuardService(prisma, {} as StellarService, {} as VerificationService);

    await expect(svc.markSubmitted("insp_1", "tx_hash_1")).resolves.toEqual({ ok: true });
    expect(update).toHaveBeenCalledWith({ where: { id: "insp_1" }, data: { txHash: "tx_hash_1" } });

    await expect(svc.markSubmitted("missing", "tx")).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });
  });
});
