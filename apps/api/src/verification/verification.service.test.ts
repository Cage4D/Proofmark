import { createHash } from "crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import type { StellarService } from "../stellar/stellar.service";
import { RebuildDispatcherService } from "./rebuild-dispatcher.service";
import { createVerification } from "./create-verification";

const CONTRACT = "CD7MGLW4L7BP3QYEKMLDDMC7YDC5R2K5QLB5W57EP2M6JLCSO7X6NJYN";
const WASM = "e".repeat(64);
const OUR_RELEASE = "https://github.com/Cage4D/Proofmark/releases/download/source-archive/source.tar.gz";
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
      count: vi.fn().mockResolvedValue(0),
    },
  };

  const stellar = {
    getContractWasmHash: vi.fn().mockResolvedValue({ wasmHash: WASM, isBuiltIn: false }),
    getWasmBytes: vi.fn().mockResolvedValue(Buffer.from([0x00, 0x61, 0x73, 0x6d, 1, 0, 0, 0])),
    recordVerdict: vi.fn().mockResolvedValue("a".repeat(64)),
    readVerdict: vi.fn().mockResolvedValue("unknown"),
  };

  const github = {
    verify: vi.fn().mockResolvedValue({ status: "NOT_APPLICABLE", summary: "No repo.", details: {} }),
  };

  const stellarExpert = {
    check: vi.fn().mockResolvedValue({ status: "NOT_APPLICABLE", summary: "No record.", details: {}, finished: true }),
  };

  const dispatcher = new RebuildDispatcherService(prisma as unknown as PrismaService);
  const service = createVerification({
    prisma: prisma as unknown as PrismaService,
    stellar: stellar as unknown as StellarService,
    github,
    stellarExpert,
    dispatcher,
  });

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

/** Enough of the check and verdict tables to follow one contract through several checks. */
function withHistory(rows: { checks?: Row[]; verdicts?: Row[] }) {
  const checks = [...(rows.checks ?? [])];
  const verdicts = [...(rows.verdicts ?? [])];
  const mocks = createMocks({
    wasmRow: {
      hash: WASM,
      sourceRepo: "github:Cage4D/Proofmark",
      build: { bldimg: "docker.io/stellar/stellar-cli@sha256:" + "1".repeat(64), source_sha256: "2".repeat(64), source_uri: OUR_RELEASE },
    },
  });
  const matches = (row: Row, where: Row) =>
    Object.entries(where).every(([key, want]) => {
      const value = row[key];
      if (want === undefined) return true;
      if (want && typeof want === "object") {
        const filter = want as { in?: unknown[]; notIn?: unknown[]; gte?: Date };
        if (filter.in) return filter.in.includes(value);
        if (filter.notIn) return !filter.notIn.includes(value);
        if (filter.gte) return (value as Date) >= filter.gte;
      }
      return value === want;
    });
  // Rows are added in time order, so the newest match is last.
  const first = (table: Row[]) => async ({ where, orderBy }: { where: Row; orderBy?: Record<string, "asc" | "desc"> }) =>
    table.filter((r) => matches(r, where)).at(Object.values(orderBy ?? {})[0] === "asc" ? 0 : -1) ?? null;
  mocks.prisma.checkRun.findFirst.mockImplementation(first(checks));
  mocks.prisma.verdict.findFirst.mockImplementation(first(verdicts));
  mocks.prisma.checkRun.create.mockImplementation(async ({ data }: { data: Row }) => {
    const row = { id: `chk_${checks.length}`, createdAt: new Date(), ...data };
    checks.push(row);
    return row as never;
  });
  mocks.prisma.verdict.create.mockImplementation(async ({ data }: { data: Row }) => {
    verdicts.push(data);
    return data as never;
  });
  vi.spyOn(mocks.dispatcher, "dispatch").mockResolvedValue(undefined);
  return { ...mocks, checks, verdicts };
}
type Row = Record<string, unknown>;

const TWO_DAYS_AGO = new Date(Date.now() - 48 * 60 * 60 * 1000);
const past = (method: string, status: string, details: Row = {}): Row => ({
  id: `old_${method}`, network: "testnet", wasmHash: WASM, method, status, summary: "", details, createdAt: TWO_DAYS_AGO, finishedAt: TWO_DAYS_AGO,
});
const verdictRow = (level: string, wasmHash = WASM): Row => ({
  network: "testnet", contractId: CONTRACT, wasmHash, level, reason: "", checkedAt: TWO_DAYS_AGO, onchainTxHash: "b".repeat(64),
});

describe("a contract nobody has looked up before", () => {
  it("gets one verdict, not two, when the first request is already a check", async () => {
    const { service, verdicts } = withHistory({});
    await service.verifyContract("testnet", CONTRACT);
    expect(verdicts).toHaveLength(1);
  });
});

describe("Check again on an old result", () => {
  it("keeps MATCHED while the new rebuild waits, and writes nothing on-chain", async () => {
    const { service, stellar, github, checks, dispatcher } = withHistory({
      checks: [past("SEP58_REBUILD", "PASSED", { sourceUri: OUR_RELEASE })],
      verdicts: [verdictRow("MATCHED")],
    });
    github.verify.mockResolvedValue({ status: "PASSED", summary: "Signed.", details: { gitCommit: "5216fb4" } });

    const result = await service.verifyContract("testnet", CONTRACT);

    expect(dispatcher.dispatch).toHaveBeenCalledOnce();
    expect(checks.at(-1)).toMatchObject({ method: "SEP58_REBUILD", status: "QUEUED" });
    expect(result.verdict.level).toBe("MATCHED");
    expect(stellar.recordVerdict).not.toHaveBeenCalled();
  });

  it("still shows the last finished results, and says so, when the new tries can't finish", async () => {
    const { service, github, dispatcher, checks } = withHistory({
      checks: [past("SEP55_ATTESTATION", "PASSED"), past("SEP58_REBUILD", "PASSED", { sourceUri: OUR_RELEASE })],
      verdicts: [verdictRow("MATCHED")],
    });
    github.verify.mockResolvedValue({ status: "ERROR", summary: "Rate limited.", details: {} });
    vi.mocked(dispatcher.dispatch).mockImplementation(async () => {
      Object.assign(checks.at(-1)!, { status: "ERROR", summary: "Could not queue the rebuild." });
    });

    await service.verifyContract("testnet", CONTRACT);
    const shown = (await service.getContractDetail("testnet", CONTRACT)).checks;

    const finishedAt = TWO_DAYS_AGO.toISOString();
    expect(shown.find((c) => c.method === "SEP55_ATTESTATION")).toMatchObject({
      status: "PASSED", finishedAt, unfinishedRetry: { summary: "Rate limited." },
    });
    expect(shown.find((c) => c.method === "SEP58_REBUILD")).toMatchObject({
      status: "PASSED", finishedAt, unfinishedRetry: { summary: "Could not queue the rebuild." },
    });
  });

  it("shows the error when no earlier check ever finished", async () => {
    const { service, github } = withHistory({});
    github.verify.mockResolvedValue({ status: "ERROR", summary: "Rate limited.", details: {} });
    const { checks } = await service.getContractDetail("testnet", CONTRACT);
    const record = checks.find((c) => c.method === "SEP55_ATTESTATION");
    expect(record).toMatchObject({ status: "ERROR", summary: "Rate limited." });
    expect(record).not.toHaveProperty("unfinishedRetry");
  });

  it("never clears a mismatch, even when GitHub errors and the rebuild can't finish", async () => {
    const mismatch = past("SEP58_REBUILD", "FAILED", { reason: "hash_mismatch" });
    const { service, github } = withHistory({ checks: [mismatch], verdicts: [verdictRow("MISMATCH")] });
    github.verify.mockResolvedValue({ status: "ERROR", summary: "Down.", details: {} });

    expect((await service.verifyContract("testnet", CONTRACT)).verdict.level).toBe("MISMATCH");
  });

  it("rewrites an on-chain record that points at another API", async () => {
    const { service, stellar } = withHistory({
      checks: [past("SEP58_REBUILD", "PASSED", { sourceUri: OUR_RELEASE })],
      verdicts: [verdictRow("MATCHED")],
    });
    stellar.readVerdict.mockResolvedValue({ level: "MATCHED", evidenceUri: "http://elsewhere.example/v1/wasm" });
    await service.verifyContract("testnet", CONTRACT);
    expect(stellar.recordVerdict).toHaveBeenCalledOnce();
  });
});

describe("a contract upgraded to different code", () => {
  const OLD_CODE = "d".repeat(64);

  it("is judged on the code it runs now, not the verdict for its old code", async () => {
    const { service } = withHistory({ verdicts: [verdictRow("MATCHED", OLD_CODE)] });
    const detail = await service.getContractDetail("testnet", CONTRACT);
    expect(detail.verdict.level).toBe("NONE");
    expect(detail.previousCode).toMatchObject({ wasmHash: OLD_CODE, level: "MATCHED" });
  });
});

describe("VerificationService.handleRebuildCallback", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("throws 404 when checkId does not exist", async () => {
    const { service } = createMocks({ checkRow: null });

    await expect(
      service.handleRebuildCallback({ checkId: "missing", status: "PASSED" }),
    ).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });
  });

  it("ignores late callbacks for already finished checks", async () => {
    const { prisma, service } = createMocks({
      checkRow: { id: "chk_done", status: "PASSED", network: "testnet", wasmHash: WASM },
    });

    const res = await service.handleRebuildCallback({ checkId: "chk_done", status: "FAILED" });
    expect(res).toEqual({ ok: true });
    expect(prisma.checkRun.update).not.toHaveBeenCalled();
  });

  it("records MATCHED verdict when rebuild callback passes", async () => {
    const { prisma, service } = createMocks({
      checkRow: { id: "chk_1", status: "QUEUED", network: "testnet", wasmHash: WASM },
    });
    prisma.checkRun.findFirst.mockImplementation(async ({ where }: { where: { method?: string } }) => {
      if (where.method === "SEP58_REBUILD") {
        return { id: "chk_1", method: "SEP58_REBUILD", status: "PASSED", details: { originalHash: WASM, rebuiltHash: WASM, sourceUri: OUR_RELEASE } };
      }
      return null;
    });

    const res = await service.handleRebuildCallback(
      { checkId: "chk_1", status: "PASSED", originalHash: WASM, rebuiltHash: WASM },
    );
    expect(res).toEqual({ ok: true });
    expect(prisma.verdict.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ level: "MATCHED" }) }),
    );
  });

  it("records MISMATCH verdict when rebuilt hash differs from on-chain hash", async () => {
    const { prisma, service } = createMocks({
      checkRow: { id: "chk_2", status: "RUNNING", network: "testnet", wasmHash: WASM },
    });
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
    );
    expect(prisma.verdict.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ level: "MISMATCH" }) }),
    );
  });

  it("keeps the verdict when a rebuild couldn't finish", async () => {
    const { service, checks, prisma } = withHistory({
      checks: [past("SEP58_REBUILD", "PASSED", { sourceUri: OUR_RELEASE }), past("SEP58_REBUILD", "QUEUED")],
      verdicts: [verdictRow("MATCHED")],
    });
    checks[1].id = "chk_retry";
    prisma.checkRun.findUnique.mockResolvedValue(checks[1]);
    prisma.checkRun.update.mockImplementation((async ({ data }: { data: Row }) => Object.assign(checks[1], data)) as never);

    await service.handleRebuildCallback({ checkId: "chk_retry", status: "ERROR", log: "docker pull failed" });

    expect(checks[1]).toMatchObject({ status: "ERROR", error: "docker pull failed" });
    expect((await service.getContractDetail("testnet", CONTRACT)).verdict.level).toBe("MATCHED");
  });
});

describe("the evidence behind an on-chain record", () => {
  it("is published exactly as it was hashed, even after later checks", async () => {
    const { service, stellar, github, prisma } = withHistory({
      checks: [past("SEP58_REBUILD", "PASSED", { sourceUri: OUR_RELEASE })],
    });
    prisma.contract.findMany.mockResolvedValue([]);
    await service.getContractDetail("testnet", CONTRACT);
    const [, , recordedHash] = stellar.recordVerdict.mock.calls[0];

    // A later check with a different outcome for GitHub's record, but the same level.
    github.verify.mockResolvedValue({ status: "PASSED", summary: "Signed.", details: {} });
    await service.verifyContract("testnet", CONTRACT);
    expect(stellar.recordVerdict).toHaveBeenCalledOnce();

    const { evidence } = await service.getWasmDetail("testnet", WASM);
    expect(evidence?.sha256).toBe(recordedHash);
    expect(createHash("sha256").update(evidence!.document).digest("hex")).toBe(recordedHash);
  });
});
