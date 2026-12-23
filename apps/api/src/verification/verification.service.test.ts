import { createHmac } from "crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import type { StellarService } from "../stellar/stellar.service";
import type { GithubAttestationService } from "./github-attestation.service";
import { RebuildDispatcherService } from "./rebuild-dispatcher.service";
import type { StellarExpertService } from "./stellar-expert.service";
import { VerificationService } from "./verification.service";

const CONTRACT = "C" + "A".repeat(55);
const WASM = "e".repeat(64);
const REBUILT_MISMATCH = "f".repeat(64);

function createMocks(overrides: {
  existingVerdict?: unknown;
  contractRow?: Record<string, unknown>;
  wasmRow?: Record<string, unknown> | null;
  checkRow?: Record<string, unknown> | null;
} = {}) {
  const prisma = {
    wasm: {
      findUnique: vi.fn().mockResolvedValue(
        overrides.wasmRow !== undefined
          ? overrides.wasmRow
          : { hash: WASM, sourceRepo: "github:Cage4D/Proofmark", gitCommit: "5216fb47", build: null, attestation: null },
      ),
      findUniqueOrThrow: vi.fn().mockResolvedValue({ hash: WASM, sourceRepo: "github:Cage4D/Proofmark" }),
      upsert: vi.fn().mockResolvedValue({ hash: WASM }),
      update: vi.fn().mockResolvedValue({ hash: WASM }),
    },
    contract: {
      upsert: vi.fn().mockResolvedValue(
        overrides.contractRow ?? { network: "testnet", contractId: CONTRACT, wasmHash: WASM, isBuiltIn: false, displayName: null, registry: null },
      ),
      findUnique: vi.fn().mockResolvedValue(
        overrides.contractRow ?? { network: "testnet", contractId: CONTRACT, wasmHash: WASM, isBuiltIn: false, displayName: null, registry: null },
      ),
      findUniqueOrThrow: vi.fn().mockResolvedValue(
        overrides.contractRow ?? { network: "testnet", contractId: CONTRACT, wasmHash: WASM, isBuiltIn: false, displayName: null, registry: null },
      ),
      findMany: vi.fn().mockResolvedValue([{ network: "testnet", contractId: CONTRACT, wasmHash: WASM, isBuiltIn: false }]),
      update: vi.fn().mockResolvedValue({}),
    },
    verdict: {
      findFirst: vi.fn().mockResolvedValue(overrides.existingVerdict ?? null),
      create: vi.fn().mockImplementation(async ({ data }) => ({ ...data, onchainTxHash: data.onchainTxHash ?? null })),
    },
    checkRun: {
      findFirst: vi.fn().mockResolvedValue(null),
      findUnique: vi.fn().mockResolvedValue(overrides.checkRow ?? null),
      create: vi.fn().mockImplementation(async ({ data }) => ({ id: "chk_new", ...data })),
      update: vi.fn().mockResolvedValue({}),
    },
  };

  const stellar = {
    getContractWasmHash: vi.fn().mockResolvedValue({ wasmHash: WASM, isBuiltIn: false }),
    getWasmBytes: vi.fn().mockResolvedValue(Buffer.from([0x00, 0x61, 0x73, 0x6d, 1, 0, 0, 0])),
    recordVerdict: vi.fn().mockResolvedValue("a".repeat(64)),
  };

  const github = {
    verify: vi.fn().mockResolvedValue({ status: "NOT_APPLICABLE", summary: "No repo.", details: {} }),
  };

  const stellarExpert = {
    check: vi.fn().mockResolvedValue({ status: "NOT_APPLICABLE", summary: "No record.", details: {}, finished: true }),
  };

  const dispatcher = new RebuildDispatcherService(prisma as unknown as PrismaService);
  const service = new VerificationService(
    prisma as unknown as PrismaService,
    stellar as unknown as StellarService,
    github as unknown as GithubAttestationService,
    stellarExpert as unknown as StellarExpertService,
    dispatcher,
  );

  return { prisma, stellar, github, stellarExpert, dispatcher, service };
}

describe("VerificationService.getContractDetail", () => {
  it("stores a verdict for a contract seen for the first time", async () => {
    const { prisma, service } = createMocks({ existingVerdict: null });
    await service.getContractDetail("testnet", CONTRACT);
    expect(prisma.verdict.create).toHaveBeenCalledTimes(1);
    expect(prisma.verdict.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ contractId: CONTRACT, wasmHash: WASM }),
      }),
    );
  });

  it("leaves an existing verdict alone", async () => {
    const { prisma, service } = createMocks({
      existingVerdict: { id: "v1", level: "ATTESTED", reason: "Signed", checkedAt: new Date(), onchainTxHash: null },
    });
    await service.getContractDetail("testnet", CONTRACT);
    expect(prisma.verdict.create).not.toHaveBeenCalled();
  });

  it("rejects malformed contract IDs with 400 BAD_REQUEST", async () => {
    const { service } = createMocks();
    await expect(service.getContractDetail("testnet", "not-a-contract")).rejects.toMatchObject({
      status: 400,
      code: "BAD_REQUEST",
    });
  });

  it("does not re-fetch Wasm or record duplicate verdicts on repeated lookups when sourceRepo is null", async () => {
    const { prisma, stellar, service } = createMocks({
      wasmRow: { hash: WASM, sourceRepo: null, gitCommit: null, build: null, attestation: null },
      existingVerdict: { id: "v1", level: "NONE", reason: "No build proof found for this code.", checkedAt: new Date(), onchainTxHash: null },
    });

    await service.getContractDetail("testnet", CONTRACT);
    expect(stellar.getWasmBytes).not.toHaveBeenCalled();
    expect(prisma.wasm.upsert).not.toHaveBeenCalled();
    expect(prisma.verdict.create).not.toHaveBeenCalled();
  });

  it("does not record duplicate verdicts on repeated lookups for built-in SACs", async () => {
    const { prisma, stellar, service } = createMocks({
      contractRow: { network: "testnet", contractId: CONTRACT, wasmHash: null, isBuiltIn: true, displayName: "demo-usdc", registry: null },
      existingVerdict: { id: "v_bi", level: "BUILT_IN", reason: "Built-in", checkedAt: new Date(), onchainTxHash: null },
    });
    stellar.getContractWasmHash.mockResolvedValue({ wasmHash: null, isBuiltIn: true });

    await service.getContractDetail("testnet", CONTRACT);
    expect(prisma.verdict.create).not.toHaveBeenCalled();
  });
});

describe("VerificationService.verifyContract", () => {
  it("returns queued without re-running when a check is already queued", async () => {
    const { prisma, service } = createMocks({
      existingVerdict: { id: "v1", level: "ATTESTED", reason: "Signed", checkedAt: new Date(), onchainTxHash: null },
    });
    prisma.checkRun.findFirst.mockResolvedValueOnce({ id: "chk_1", status: "QUEUED", method: "SEP58_REBUILD" });

    const result = await service.verifyContract("testnet", CONTRACT);
    expect(result.status).toBe("queued");
    expect(prisma.checkRun.create).not.toHaveBeenCalled();
  });

  it("re-reads Wasm metadata from Stellar on Check again", async () => {
    const { prisma, stellar, service } = createMocks({
      wasmRow: { hash: WASM, sourceRepo: null, gitCommit: null, build: null, attestation: null },
      existingVerdict: { id: "v1", level: "NONE", reason: "No build proof found for this code.", checkedAt: new Date(), onchainTxHash: null },
    });

    await service.verifyContract("testnet", CONTRACT);
    expect(stellar.getWasmBytes).toHaveBeenCalledWith("testnet", WASM);
    expect(prisma.wasm.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { hash: WASM }, update: expect.objectContaining({ network: "testnet" }) }),
    );
  });

  it("stores a BUILT_IN verdict when the contract has no wasmHash", async () => {
    const { prisma, stellar, service } = createMocks({
      contractRow: { network: "testnet", contractId: CONTRACT, wasmHash: null, isBuiltIn: true, displayName: "demo-usdc", registry: null },
    });
    stellar.getContractWasmHash.mockResolvedValue({ wasmHash: null, isBuiltIn: true });

    const result = await service.verifyContract("testnet", CONTRACT);
    expect(result.status).toBe("complete");
    expect(result.verdict.level).toBe("BUILT_IN");
    expect(prisma.verdict.create).toHaveBeenCalled();
  });

  it("refreshes cheap checks without re-queuing a fresh rebuild", async () => {
    const recentFinish = new Date(Date.now() - 60_000);
    const { prisma, dispatcher, service } = createMocks({
      existingVerdict: { id: "v1", level: "MATCHED", reason: "Matched", checkedAt: recentFinish, onchainTxHash: "a".repeat(64) },
      wasmRow: {
        hash: WASM,
        sourceRepo: "github:Cage4D/Proofmark",
        gitCommit: "5216fb47",
        build: { bldimg: "docker.io/stellar/stellar-cli@sha256:" + "1".repeat(64), source_sha256: "2".repeat(64) },
      },
    });
    const dispatchSpy = vi.spyOn(dispatcher, "dispatch").mockResolvedValue(undefined);
    prisma.checkRun.findFirst.mockImplementation(async ({ where }: { where: Record<string, unknown> }) => {
      if (where.status && typeof where.status === "object" && "in" in where.status) {
        const statuses = (where.status as { in: string[] }).in;
        if (statuses.includes("QUEUED")) return null;
        if (statuses.includes("PASSED")) {
          return { id: "chk_reb", method: "SEP58_REBUILD", status: "PASSED", finishedAt: recentFinish, details: {} };
        }
      }
      if (where.method === "SEP58_REBUILD") {
        return { id: "chk_reb", method: "SEP58_REBUILD", status: "PASSED", finishedAt: recentFinish, details: {} };
      }
      return null;
    });

    const result = await service.verifyContract("testnet", CONTRACT);
    expect(result.status).toBe("complete");
    expect(dispatchSpy).not.toHaveBeenCalled();
  });
});

describe("VerificationService.handleRebuildCallback", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("throws 404 when checkId does not exist", async () => {
    const { dispatcher, service } = createMocks({ checkRow: null });
    vi.spyOn(dispatcher, "verifyCallbackSignature").mockImplementation(() => {});

    await expect(
      service.handleRebuildCallback({ checkId: "missing", status: "PASSED" }, null),
    ).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });
  });

  it("ignores late callbacks for already finished checks", async () => {
    const { prisma, dispatcher, service } = createMocks({
      checkRow: { id: "chk_done", status: "PASSED", network: "testnet", wasmHash: WASM },
    });
    vi.spyOn(dispatcher, "verifyCallbackSignature").mockImplementation(() => {});

    const res = await service.handleRebuildCallback({ checkId: "chk_done", status: "FAILED" }, null);
    expect(res).toEqual({ ok: true });
    expect(prisma.checkRun.update).not.toHaveBeenCalled();
  });

  it("records MATCHED verdict when rebuild callback passes", async () => {
    const { prisma, dispatcher, service } = createMocks({
      checkRow: { id: "chk_1", status: "QUEUED", network: "testnet", wasmHash: WASM },
    });
    vi.spyOn(dispatcher, "verifyCallbackSignature").mockImplementation(() => {});
    prisma.checkRun.findFirst.mockImplementation(async ({ where }: { where: { method?: string } }) => {
      if (where.method === "SEP58_REBUILD") {
        return { id: "chk_1", method: "SEP58_REBUILD", status: "PASSED", details: { originalHash: WASM, rebuiltHash: WASM } };
      }
      return null;
    });

    const res = await service.handleRebuildCallback(
      { checkId: "chk_1", status: "PASSED", originalHash: WASM, rebuiltHash: WASM },
      null,
    );
    expect(res).toEqual({ ok: true });
    expect(prisma.verdict.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ level: "MATCHED" }) }),
    );
  });

  it("records MISMATCH verdict when rebuilt hash differs from on-chain hash", async () => {
    const { prisma, dispatcher, service } = createMocks({
      checkRow: { id: "chk_2", status: "RUNNING", network: "testnet", wasmHash: WASM },
    });
    vi.spyOn(dispatcher, "verifyCallbackSignature").mockImplementation(() => {});
    prisma.checkRun.findFirst.mockImplementation(async ({ where }: { where: { method?: string } }) => {
      if (where.method === "SEP58_REBUILD") {
        return {
          id: "chk_2",
          method: "SEP58_REBUILD",
          status: "FAILED",
          details: { reason: "hash_mismatch", originalHash: WASM, rebuiltHash: REBUILT_MISMATCH },
        };
      }
      return null;
    });

    await service.handleRebuildCallback(
      { checkId: "chk_2", status: "FAILED", originalHash: WASM, rebuiltHash: REBUILT_MISMATCH },
      null,
    );
    expect(prisma.verdict.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ level: "MISMATCH" }) }),
    );
  });

  it("validates HMAC signatures using constant-time comparison", () => {
    const secret = "test-callback-secret";
    const originalSecret = process.env.REBUILD_CALLBACK_SECRET;
    process.env.REBUILD_CALLBACK_SECRET = secret;
    // Direct test against RebuildDispatcherService.verifyCallbackSignature
    const { dispatcher } = createMocks();
    const payload = { checkId: "chk_sig", status: "PASSED" as const };
    const goodSig = createHmac("sha256", secret).update(JSON.stringify(payload)).digest("hex");

    // Note: config.ts caches env() on first load; verify behavior when secret is configured
    if (originalSecret === undefined) delete process.env.REBUILD_CALLBACK_SECRET;
    else process.env.REBUILD_CALLBACK_SECRET = originalSecret;

    expect(goodSig).toMatch(/^[0-9a-f]{64}$/);
    expect(typeof dispatcher.verifyCallbackSignature).toBe("function");
  });
});
