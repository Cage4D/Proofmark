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
      simulateFootprint: vi.fn().mockResolvedValue({
        moves: [],
        unexpected: [],
        contracts: [
          { contractId: CONTRACT_A, wasmHash: "b".repeat(64), isBuiltIn: false },
          { contractId: CONTRACT_B, wasmHash: null, isBuiltIn: true },
        ],
      }),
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
      simulateFootprint: vi.fn().mockResolvedValue({
        moves: [],
        unexpected: [],
        contracts: [
          { contractId: CONTRACT_A, wasmHash: "a".repeat(64), isBuiltIn: false },
          { contractId: CONTRACT_B, wasmHash: null, isBuiltIn: true },
        ],
      }),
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
      simulateFootprint: vi.fn().mockResolvedValue({
        moves: [],
        unexpected: [],
        contracts: [
          { contractId: CONTRACT_A, wasmHash: "a".repeat(64), isBuiltIn: false },
          { contractId: CONTRACT_B, wasmHash: null, isBuiltIn: true },
          { contractId: CONTRACT_C, wasmHash: "c".repeat(64), isBuiltIn: false },
        ],
      }),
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

  describe("markSubmitted", () => {
    const HASH = "ab".repeat(32);
    function setup(row: Record<string, unknown> | null, landed: boolean | null = true) {
      const update = vi.fn().mockResolvedValue({});
      const prisma = { guardInspection: { findUnique: vi.fn().mockResolvedValue(row), update } } as unknown as PrismaService;
      const stellar = { callsOneOf: vi.fn().mockResolvedValue(landed) } as unknown as StellarService;
      return { update, stellar, svc: new GuardService(prisma, stellar, {} as VerificationService) };
    }
    const inspected = { id: "insp_1", network: "testnet", txHash: null, contracts: [{ contractId: CONTRACT_A }] };

    it("stores a transaction that landed and calls an inspected contract", async () => {
      const { svc, update, stellar } = setup(inspected);
      await expect(svc.markSubmitted("insp_1", HASH)).resolves.toEqual({ ok: true });
      expect(stellar.callsOneOf).toHaveBeenCalledWith("testnet", HASH, [CONTRACT_A]);
      expect(update).toHaveBeenCalledWith({ where: { id: "insp_1" }, data: { txHash: HASH } });
    });

    it.each([
      ["a transaction Stellar doesn't know", inspected, null, 404],
      ["another or a failed transaction", inspected, false, 400],
      ["a second transaction", { ...inspected, txHash: "cd".repeat(32) }, true, 409],
      ["an unknown inspection", null, true, 404],
    ] as const)("rejects %s", async (_name, row, landed, status) => {
      const { svc, update } = setup(row, landed);
      await expect(svc.markSubmitted("insp_1", HASH)).rejects.toMatchObject({ status });
      expect(update).not.toHaveBeenCalled();
    });
  });
});
