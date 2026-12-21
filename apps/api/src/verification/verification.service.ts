import { Injectable, Optional } from "@nestjs/common";
import type { CheckRun } from "@prisma/client";
import type {
  CheckMethod,
  CheckStatus,
  ContractDetail,
  Level,
  Network,
  RebuildCallbackRequest,
  Verdict,
} from "@proofmark/shared";
import { ApiError } from "../common/api-error";
import { env } from "../config";
import { isContractId, isWasmHash, normalizeHash, sha256Hex } from "../domain/hash";
import { parseContractMeta, parseMetaEntriesFromWasm } from "../domain/meta";
import { deriveLevel, levelLabel, levelReason, STALENESS_WINDOW_MS } from "../domain/verdict";
import { PrismaService } from "../prisma/prisma.service";
import { StellarService } from "../stellar/stellar.service";
import { GithubAttestationService } from "./github-attestation.service";
import { RebuildDispatcherService } from "./rebuild-dispatcher.service";
import { StellarExpertService } from "./stellar-expert.service";
import {
  asRecord,
  toCheck,
  toContractInfo,
  toInputJson,
  toNullableInputJson,
  toVerdict,
  toWasmInfo,
} from "./verification.mappers";

const BUILTIN_WASM_PLACEHOLDER = "builtin-stellar-asset-contract";
const MAX_SHARED_CONTRACTS = 20;
const CHECK_METHODS: readonly CheckMethod[] = [
  "META_PARSE",
  "SEP55_ATTESTATION",
  "SEP58_REBUILD",
  "STELLAR_EXPERT",
];

type RecordableLevel = Exclude<Level, "BUILT_IN">;

@Injectable()
export class VerificationService {
  private readonly stellarExpert: StellarExpertService;
  private readonly rebuildDispatcher: RebuildDispatcherService;

  constructor(
    private readonly prisma: PrismaService,
    private readonly stellar: StellarService,
    private readonly github: GithubAttestationService,
    @Optional() stellarExpert?: StellarExpertService,
    @Optional() rebuildDispatcher?: RebuildDispatcherService,
  ) {
    this.stellarExpert = stellarExpert ?? new StellarExpertService();
    this.rebuildDispatcher = rebuildDispatcher ?? new RebuildDispatcherService(prisma);
  }

  async getContractDetail(network: Network, id: string): Promise<ContractDetail> {
    const resolved = await this.resolveContract(network, id);
    return this.buildContractDetail(network, resolved.contractId);
  }

  async getWasmDetail(network: Network, hash: string) {
    const wasmHash = normalizeHash(hash);
    if (!isWasmHash(wasmHash)) throw new ApiError(400, "BAD_REQUEST", "Invalid code hash.");
    const wasm = await this.ensureWasmRecord(network, wasmHash);
    const verdict = await this.currentVerdict(network, null, wasm.hash);
    const checks = await this.latestChecks(network, wasm.hash);
    const contracts = await this.prisma.contract.findMany({
      where: { network, wasmHash: wasm.hash },
      orderBy: { createdAt: "asc" },
    });
    return {
      wasm: toWasmInfo(wasm, verdict),
      verdict,
      checks: checks.map(toCheck),
      contracts: contracts.map(toContractInfo),
    };
  }

  async verifyContract(network: Network, id: string) {
    const resolved = await this.resolveContract(network, id);
    const contract = await this.prisma.contract.findUniqueOrThrow({
      where: { network_contractId: { network, contractId: resolved.contractId } },
    });
    if (!contract.wasmHash) {
      const verdict = await this.storeBuiltInVerdict(network, contract.contractId);
      return { status: "complete" as const, contract: toContractInfo(contract), verdict };
    }

    const running = await this.prisma.checkRun.findFirst({
      where: { network, wasmHash: contract.wasmHash, status: { in: ["QUEUED", "RUNNING"] } },
    });
    if (running) {
      const verdict = await this.currentVerdict(network, contract.contractId, contract.wasmHash);
      const status = running.status === "QUEUED" ? ("queued" as const) : ("running" as const);
      return { status, contract: toContractInfo(contract), verdict };
    }

    const lastRebuild = await this.prisma.checkRun.findFirst({
      where: {
        network,
        wasmHash: contract.wasmHash,
        method: "SEP58_REBUILD",
        status: { in: ["PASSED", "FAILED"] },
      },
      orderBy: { createdAt: "desc" },
    });
    if (lastRebuild?.finishedAt && this.isFresh(lastRebuild.finishedAt)) {
      // Keep the last rebuild result, but refresh cheap checks (metadata, SEP-55 + commit, Stellar Expert).
      await this.runChecks(network, contract.contractId, contract.wasmHash, { forceRebuild: true });
      const verdict = await this.currentVerdict(network, contract.contractId, contract.wasmHash);
      const fresh = await this.prisma.contract.findUniqueOrThrow({
        where: { network_contractId: { network, contractId: contract.contractId } },
      });
      return { status: "complete" as const, contract: toContractInfo(fresh), verdict };
    }

    await this.runChecks(network, contract.contractId, contract.wasmHash, { forceRebuild: true });
    const verdict = await this.currentVerdict(network, contract.contractId, contract.wasmHash);
    const latest = await this.prisma.checkRun.findFirst({
      where: { network, wasmHash: contract.wasmHash },
      orderBy: { createdAt: "desc" },
    });
    const status =
      latest?.status === "RUNNING"
        ? ("running" as const)
        : latest?.status === "QUEUED"
          ? ("queued" as const)
          : ("complete" as const);
    return { status, contract: toContractInfo(contract), verdict };
  }

  async resolveAndEnsureForGuard(
    network: Network,
    contractId: string,
    known?: { wasmHash: string | null; isBuiltIn: boolean },
  ) {
    const info = known ?? (await this.stellar.getContractWasmHash(network, contractId));
    const contract = await this.prisma.contract.upsert({
      where: { network_contractId: { network, contractId } },
      update: { wasmHash: info.wasmHash, isBuiltIn: info.isBuiltIn },
      create: { network, contractId, wasmHash: info.wasmHash, isBuiltIn: info.isBuiltIn },
    });

    if (info.isBuiltIn) {
      await this.storeBuiltInVerdict(network, contractId);
      const verdict = await this.currentVerdict(network, contractId, null);
      return { contract: toContractInfo({ ...contract, isBuiltIn: true, wasmHash: null }), verdict };
    }
    if (!info.wasmHash) {
      const verdict = await this.currentVerdict(network, contractId, null);
      return { contract: toContractInfo(contract), verdict };
    }

    await this.ensureWasmRecord(network, info.wasmHash);
    await this.runChecks(network, contractId, info.wasmHash, { forceRebuild: false });
    const verdict = await this.currentVerdict(network, contractId, info.wasmHash);
    const fresh = await this.prisma.contract.findUniqueOrThrow({
      where: { network_contractId: { network, contractId } },
    });
    return { contract: toContractInfo(fresh), verdict };
  }

  async handleRebuildCallback(payload: RebuildCallbackRequest, signature?: string | null) {
    this.rebuildDispatcher.verifyCallbackSignature(payload, signature);

    const check = await this.prisma.checkRun.findUnique({ where: { id: payload.checkId } });
    if (!check) throw new ApiError(404, "NOT_FOUND", "Check not found.");
    if (check.status === "PASSED" || check.status === "FAILED") return { ok: true };

    const outcome = this.rebuildDispatcher.formatCallbackOutcome(payload, check.wasmHash);
    await this.prisma.checkRun.update({
      where: { id: check.id },
      data: {
        status: payload.status,
        summary: outcome.summary,
        details: toInputJson(outcome.details),
        runUrl: payload.runUrl ?? null,
        error: outcome.error,
        finishedAt: new Date(),
      },
    });

    if (check.wasmHash) {
      if (payload.image || payload.sourceSha256 || payload.sourceUri) {
        const currentBuild = await this.getWasmBuild(check.wasmHash);
        await this.prisma.wasm
          .update({
            where: { hash: check.wasmHash },
            data: {
              build: toInputJson({
                ...currentBuild,
                image: payload.image,
                source_sha256: payload.sourceSha256,
                source_uri: payload.sourceUri,
              }),
            },
          })
          .catch(() => {});
      }
      await this.refreshVerdict(check.network as Network, null, check.wasmHash);
    }
    return { ok: true };
  }

  async buildContractDetail(network: Network, contractId: string): Promise<ContractDetail> {
    const contract = await this.prisma.contract.findUnique({
      where: { network_contractId: { network, contractId } },
    });
    if (!contract) throw new ApiError(404, "NOT_FOUND", "Contract not found.");
    const wasm = contract.wasmHash
      ? await this.prisma.wasm.findUnique({ where: { hash: contract.wasmHash } })
      : null;
    const verdict = await this.currentVerdict(network, contractId, contract.wasmHash);
    const checks = contract.wasmHash ? await this.latestChecks(network, contract.wasmHash) : [];
    const sharedContracts = contract.wasmHash
      ? await this.prisma.contract.findMany({
          where: { network, wasmHash: contract.wasmHash, NOT: { contractId } },
          take: MAX_SHARED_CONTRACTS,
        })
      : [];

    return {
      contract: toContractInfo(contract),
      wasm: wasm ? toWasmInfo(wasm, verdict) : null,
      verdict,
      checks: checks.map(toCheck),
      sharedWith: sharedContracts.map(toContractInfo),
    };
  }

  async currentVerdict(network: Network, contractId: string | null, wasmHash: string | null): Promise<Verdict> {
    const row = contractId
      ? await this.prisma.verdict.findFirst({ where: { network, contractId }, orderBy: { checkedAt: "desc" } })
      : wasmHash
        ? await this.prisma.verdict.findFirst({ where: { network, wasmHash }, orderBy: { checkedAt: "desc" } })
        : null;
    if (row) return toVerdict(row);
    if (contractId) {
      const contract = await this.prisma.contract.findUnique({
        where: { network_contractId: { network, contractId } },
      });
      if (contract?.isBuiltIn) {
        return {
          level: "BUILT_IN",
          label: levelLabel("BUILT_IN"),
          reason: levelReason("BUILT_IN"),
          checkedAt: new Date().toISOString(),
          staleness: "fresh",
        };
      }
    }
    return {
      level: "NONE",
      label: levelLabel("NONE"),
      reason: levelReason("NONE"),
      checkedAt: new Date().toISOString(),
      staleness: "fresh",
    };
  }

  private async resolveContract(network: Network, id: string) {
    const trimmed = id.trim();
    if (!isContractId(trimmed)) throw new ApiError(400, "BAD_REQUEST", "Invalid contract id.");
    const info = await this.stellar.getContractWasmHash(network, trimmed);
    // Contract.wasmHash references Wasm.hash, so the Wasm row must exist first.
    if (info.wasmHash) await this.ensureWasmRecord(network, info.wasmHash);
    const contract = await this.prisma.contract.upsert({
      where: { network_contractId: { network, contractId: trimmed } },
      update: { wasmHash: info.wasmHash, isBuiltIn: info.isBuiltIn },
      create: { network, contractId: trimmed, wasmHash: info.wasmHash, isBuiltIn: info.isBuiltIn },
    });
    if (!info.wasmHash && info.isBuiltIn) await this.storeBuiltInVerdict(network, trimmed);
    // A contract seen for the first time runs its checks inside ensureWasmRecord before this
    // row exists, so derive and store a verdict now instead of waiting for a rebuild callback.
    if (info.wasmHash) {
      const hasVerdict = await this.prisma.verdict.findFirst({
        where: { network, contractId: contract.contractId },
      });
      if (!hasVerdict) await this.refreshVerdict(network, contract.contractId, info.wasmHash);
    }
    return { contractId: contract.contractId };
  }

  private async ensureWasmRecord(network: Network, wasmHash: string) {
    const existing = await this.prisma.wasm.findUnique({ where: { hash: wasmHash } });
    if (existing && existing.sourceRepo !== null) return existing;

    const bytes = await this.stellar.getWasmBytes(network, wasmHash);
    const entries = parseMetaEntriesFromWasm(bytes);
    const meta = parseContractMeta(entries);
    const buildJson = toNullableInputJson(meta.sep58);
    await this.prisma.wasm.upsert({
      where: { hash: wasmHash },
      update: {
        network,
        sizeBytes: bytes.length,
        sourceRepo: meta.sourceRepo,
        homeDomain: meta.homeDomain,
        gitCommit: meta.gitCommit,
        build: buildJson,
      },
      create: {
        hash: wasmHash,
        network,
        sizeBytes: bytes.length,
        sourceRepo: meta.sourceRepo,
        homeDomain: meta.homeDomain,
        gitCommit: meta.gitCommit,
        build: buildJson,
      },
    });

    await this.runChecks(network, null, wasmHash, { forceRebuild: false });
    return this.prisma.wasm.findUniqueOrThrow({ where: { hash: wasmHash } });
  }

  private async runChecks(
    network: Network,
    contractId: string | null,
    wasmHash: string,
    opts: { forceRebuild: boolean },
  ) {
    const wasm = await this.prisma.wasm.findUnique({ where: { hash: wasmHash } });
    if (!wasm) throw new ApiError(404, "NOT_FOUND", "Code not found.");

    await this.upsertCheck(network, wasmHash, "META_PARSE", {
      status: "PASSED",
      summary: "Read contract metadata.",
      details: { wasmHash, sourceRepo: wasm.sourceRepo, homeDomain: wasm.homeDomain },
      finished: true,
    });

    if (contractId && network === "testnet") {
      const expert = await this.stellarExpert.check(network, contractId);
      await this.upsertCheck(network, wasmHash, "STELLAR_EXPERT", expert);
    }

    await this.runSep55Check(network, wasmHash, wasm.sourceRepo, opts.forceRebuild);
    await this.runSep58Check(network, contractId, wasmHash, wasm.sourceRepo, asRecord(wasm.build), opts.forceRebuild);
    await this.refreshVerdict(network, contractId, wasmHash);
  }

  private async runSep55Check(
    network: Network,
    wasmHash: string,
    sourceRepo: string | null,
    forceRebuild: boolean,
  ) {
    if (!sourceRepo) {
      await this.upsertCheck(network, wasmHash, "SEP55_ATTESTATION", {
        status: "NOT_APPLICABLE",
        summary: "No source repository was declared in this contract's metadata.",
        details: {},
        finished: true,
      });
      return;
    }

    const existing = await this.latestCheck(network, wasmHash, "SEP55_ATTESTATION");
    if (existing && !forceRebuild && existing.status !== "ERROR") return;

    const result = await this.github.verify(sourceRepo, wasmHash);
    await this.upsertCheck(network, wasmHash, "SEP55_ATTESTATION", {
      status: result.status,
      summary: result.summary,
      details: result.details,
      finished: true,
    });

    if (typeof result.details.gitCommit === "string" && result.details.gitCommit) {
      await this.prisma.wasm.update({
        where: { hash: wasmHash },
        data: { gitCommit: result.details.gitCommit, attestation: toInputJson(result.details) },
      });
    } else if (result.status === "PASSED") {
      await this.prisma.wasm.update({
        where: { hash: wasmHash },
        data: { attestation: toInputJson(result.details) },
      });
    }
  }

  private async runSep58Check(
    network: Network,
    contractId: string | null,
    wasmHash: string,
    sourceRepo: string | null,
    sep58: Record<string, unknown> | null,
    forceRebuild: boolean,
  ) {
    const canRebuild = Boolean(sep58?.bldimg && sep58?.source_sha256 && sourceRepo);
    if (!canRebuild) {
      await this.upsertCheck(network, wasmHash, "SEP58_REBUILD", {
        status: "NOT_APPLICABLE",
        summary: "No source repository was declared in this contract's metadata.",
        details: {},
        finished: true,
      });
      return;
    }

    const existing = await this.latestCheck(network, wasmHash, "SEP58_REBUILD");
    const shouldQueue = forceRebuild || !existing || existing.status === "ERROR";
    const stillFresh =
      Boolean(existing?.finishedAt) &&
      this.isFresh(existing!.finishedAt!) &&
      (existing!.status === "PASSED" || existing!.status === "FAILED");

    if (shouldQueue && !stillFresh) {
      const check = await this.createCheck(network, wasmHash, "SEP58_REBUILD", "QUEUED", "Rebuild queued.", {
        sourceRepo,
        contractId,
      });
      await this.rebuildDispatcher.dispatch(check.id, network, wasmHash, contractId);
    }
  }

  private async getWasmBuild(hash: string): Promise<Record<string, unknown>> {
    const wasm = await this.prisma.wasm.findUnique({ where: { hash } });
    return asRecord(wasm?.build) ?? {};
  }

  private async refreshVerdict(network: Network, contractId: string | null, wasmHash: string | null) {
    if (!wasmHash) return;
    const wasm = await this.prisma.wasm.findUnique({ where: { hash: wasmHash } });
    const checks = await this.latestChecks(network, wasmHash);
    const prev = await this.prisma.verdict.findFirst({
      where: { network, wasmHash },
      orderBy: { checkedAt: "desc" },
    });
    const level = deriveLevel(
      checks.map((c) => ({ method: c.method, status: c.status, details: asRecord(c.details) })),
      { isBuiltIn: false, previousLevel: prev?.level as Level | undefined },
    );
    const reason = levelReason(level, { sourceRepo: wasm?.sourceRepo, gitCommit: wasm?.gitCommit });
    const checkedAt = new Date();

    let onchainTxHash: string | null = prev?.onchainTxHash ?? null;
    const levelChanged = !prev || prev.level !== level;
    if ((levelChanged || !onchainTxHash) && network === "testnet" && level !== "BUILT_IN") {
      const canonical = JSON.stringify({
        network,
        wasmHash,
        level,
        checks: checks.map((c) => ({ id: c.id, method: c.method, status: c.status })),
      });
      const evidenceSha256 = sha256Hex(canonical);
      const evidenceUri = `${env().PUBLIC_API_URL}/v1/wasm/${network}/${wasmHash}`;
      onchainTxHash = await this.stellar.recordVerdict(
        wasmHash,
        level as RecordableLevel,
        evidenceSha256,
        evidenceUri,
      );
    }

    const checksJson = toInputJson(checks.map((c) => ({ id: c.id, method: c.method, status: c.status })));
    if (contractId) {
      await this.prisma.verdict.create({
        data: { network, contractId, wasmHash, level, reason, checks: checksJson, checkedAt, onchainTxHash },
      });
    } else {
      const contracts = await this.prisma.contract.findMany({ where: { network, wasmHash } });
      for (const contract of contracts) {
        await this.prisma.verdict.create({
          data: {
            network,
            contractId: contract.contractId,
            wasmHash,
            level,
            reason,
            checks: checksJson,
            checkedAt,
            onchainTxHash,
          },
        });
      }
    }
  }

  private async storeBuiltInVerdict(network: Network, contractId: string): Promise<Verdict> {
    const checkedAt = new Date();
    const reason = levelReason("BUILT_IN");
    // Verdict.wasmHash has a foreign key to Wasm.hash; built-in SACs have no Wasm,
    // so they share a synthetic placeholder Wasm record.
    await this.prisma.wasm.upsert({
      where: { hash: BUILTIN_WASM_PLACEHOLDER },
      update: { network },
      create: { hash: BUILTIN_WASM_PLACEHOLDER, network, sizeBytes: null },
    });
    await this.prisma.contract.update({
      where: { network_contractId: { network, contractId } },
      data: { isBuiltIn: true, wasmHash: null },
    });
    const verdictRow = await this.prisma.verdict.create({
      data: {
        network,
        contractId,
        wasmHash: BUILTIN_WASM_PLACEHOLDER,
        level: "BUILT_IN",
        reason,
        checks: toInputJson([]),
        checkedAt,
      },
    });
    return toVerdict({
      level: "BUILT_IN",
      reason,
      checkedAt,
      onchainTxHash: verdictRow.onchainTxHash,
    });
  }

  private async latestChecks(network: Network, wasmHash: string): Promise<CheckRun[]> {
    const out: CheckRun[] = [];
    for (const method of CHECK_METHODS) {
      const row = await this.latestCheck(network, wasmHash, method);
      if (row) out.push(row);
    }
    return out;
  }

  private async latestCheck(network: Network, wasmHash: string, method: CheckMethod): Promise<CheckRun | null> {
    return this.prisma.checkRun.findFirst({
      where: { network, wasmHash, method },
      orderBy: { createdAt: "desc" },
    });
  }

  private async upsertCheck(
    network: Network,
    wasmHash: string,
    method: CheckMethod,
    data: { status: CheckStatus; summary: string; details: Record<string, unknown>; finished: boolean },
  ) {
    const existing = await this.latestCheck(network, wasmHash, method);
    if (existing && (existing.status === "QUEUED" || existing.status === "RUNNING") && !data.finished) {
      return existing;
    }
    if (existing && existing.status === data.status && data.status !== "ERROR") {
      return existing;
    }
    return this.createCheck(network, wasmHash, method, data.status, data.summary, data.details, data.finished);
  }

  private async createCheck(
    network: Network,
    wasmHash: string,
    method: CheckMethod,
    status: CheckStatus,
    summary: string,
    details: Record<string, unknown>,
    finished = false,
  ) {
    return this.prisma.checkRun.create({
      data: {
        network,
        wasmHash,
        method,
        status,
        summary,
        details: toInputJson(details),
        startedAt: new Date(),
        finishedAt: finished ? new Date() : null,
      },
    });
  }

  private isFresh(finishedAt: Date): boolean {
    return Date.now() - finishedAt.getTime() < STALENESS_WINDOW_MS;
  }
}
