import { Injectable } from "@nestjs/common";
import type { CheckMethod, CheckStatus, Network } from "@proofmark/shared";
import { isDeepStrictEqual } from "node:util";
import { ApiError } from "../common/api-error";
import { STALENESS_WINDOW_MS } from "../domain/verdict";
import { PrismaService } from "../prisma/prisma.service";
import { GithubAttestationService } from "./github-attestation.service";
import { RebuildDispatcherService } from "./rebuild-dispatcher.service";
import { StellarExpertService } from "./stellar-expert.service";
import { VerdictStoreService } from "./verdict-store.service";
import { asRecord, toInputJson } from "./verification.mappers";

/** A rebuild takes minutes and the workflow stops at 20, so anything older than this was lost. */
const LOST_CHECK_MS = 30 * 60 * 1000;
/** Looking at a contract may retry a check that couldn't finish, but not on every look. */
const RETRY_AFTER_MS = 60 * 60 * 1000;
/** Anyone can upload new code and ask about it, and each rebuild costs a GitHub runner. */
const MAX_REBUILDS_PER_HOUR = 20;
const QUEUE_FULL = "Too many rebuilds are waiting. Try again in an hour.";

@Injectable()
export class CheckRunnerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly github: GithubAttestationService,
    private readonly stellarExpert: StellarExpertService,
    private readonly rebuildDispatcher: RebuildDispatcherService,
    private readonly verdictStore: VerdictStoreService,
  ) {}

  isFresh(finishedAt: Date): boolean {
    return Date.now() - finishedAt.getTime() < STALENESS_WINDOW_MS;
  }

  findActiveCheck(network: Network, wasmHash: string) {
    return this.prisma.checkRun.findFirst({
      where: {
        network,
        wasmHash,
        status: { in: ["QUEUED", "RUNNING"] },
        createdAt: { gte: new Date(Date.now() - LOST_CHECK_MS) },
      },
    });
  }

  findLastFinishedRebuild(network: Network, wasmHash: string) {
    return this.prisma.checkRun.findFirst({
      where: { network, wasmHash, method: "SEP58_REBUILD", status: { in: ["PASSED", "FAILED"] } },
      orderBy: { createdAt: "desc" },
    });
  }

  findLatestCheckRun(network: Network, wasmHash: string) {
    return this.prisma.checkRun.findFirst({
      where: { network, wasmHash },
      orderBy: { createdAt: "desc" },
    });
  }

  /** True when a check couldn't finish last time and enough time has passed to try again. */
  async shouldRetry(network: Network, wasmHash: string): Promise<boolean> {
    const checks = await this.verdictStore.latestChecks(network, wasmHash);
    return checks.some((c) => c.status === "ERROR" && olderThan(c.createdAt, RETRY_AFTER_MS));
  }

  async runChecks(
    network: Network,
    contractId: string | null,
    wasmHash: string,
    opts: { forceRebuild: boolean },
  ): Promise<void> {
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
    await this.verdictStore.refreshVerdict(network, contractId, wasmHash, { syncOnchain: opts.forceRebuild });
  }

  private async runSep55Check(
    network: Network,
    wasmHash: string,
    sourceRepo: string | null,
    forceRebuild: boolean,
  ): Promise<void> {
    if (!sourceRepo) {
      await this.upsertCheck(network, wasmHash, "SEP55_ATTESTATION", {
        status: "NOT_APPLICABLE",
        summary: "No source repository was declared in this contract's metadata.",
        details: {},
        finished: true,
      });
      return;
    }

    const existing = await this.verdictStore.latestCheck(network, wasmHash, "SEP55_ATTESTATION");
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
  ): Promise<void> {
    const canRebuild = Boolean(sep58?.bldimg && sep58?.source_sha256 && sourceRepo);
    if (!canRebuild) {
      const summary = sourceRepo
        ? "This contract's metadata has no rebuild info (build image and source archive)."
        : "No source repository was declared in this contract's metadata.";
      const existing = await this.verdictStore.latestCheck(network, wasmHash, "SEP58_REBUILD");
      if (existing && existing.status === "NOT_APPLICABLE" && existing.summary === summary) return;
      await this.createCheck(network, wasmHash, "SEP58_REBUILD", "NOT_APPLICABLE", summary, {}, true);
      return;
    }

    const existing = await this.verdictStore.latestCheck(network, wasmHash, "SEP58_REBUILD");
    const waiting = existing?.status === "QUEUED" || existing?.status === "RUNNING";
    if (waiting && !olderThan(existing!.createdAt, LOST_CHECK_MS)) return;

    const shouldQueue =
      forceRebuild || !existing || waiting || (existing.status === "ERROR" && olderThan(existing.createdAt, RETRY_AFTER_MS));
    const stillFresh =
      Boolean(existing?.finishedAt) &&
      this.isFresh(existing!.finishedAt!) &&
      (existing!.status === "PASSED" || existing!.status === "FAILED");

    if (shouldQueue && !stillFresh) {
      if (await this.isRebuildQueueFull()) {
        await this.createCheck(network, wasmHash, "SEP58_REBUILD", "ERROR", QUEUE_FULL, {}, true);
        return;
      }
      const check = await this.createCheck(network, wasmHash, "SEP58_REBUILD", "QUEUED", "Rebuild queued.", {
        sourceRepo,
        contractId,
      });
      await this.rebuildDispatcher.dispatch(check.id, network, wasmHash, contractId);
    }
  }

  private async isRebuildQueueFull(): Promise<boolean> {
    const recent = await this.prisma.checkRun.count({
      where: {
        method: "SEP58_REBUILD",
        status: { not: "NOT_APPLICABLE" },
        NOT: { summary: QUEUE_FULL },
        createdAt: { gte: new Date(Date.now() - 60 * 60 * 1000) },
      },
    });
    return recent >= MAX_REBUILDS_PER_HOUR;
  }

  private async upsertCheck(
    network: Network,
    wasmHash: string,
    method: CheckMethod,
    data: { status: CheckStatus; summary: string; details: Record<string, unknown>; finished: boolean },
  ) {
    const existing = await this.verdictStore.latestCheck(network, wasmHash, method);
    if (existing && (existing.status === "QUEUED" || existing.status === "RUNNING") && !data.finished) {
      return existing;
    }
    const unchanged =
      existing?.status === data.status &&
      existing.summary === data.summary &&
      isDeepStrictEqual(asRecord(existing.details) ?? {}, JSON.parse(JSON.stringify(data.details)));
    if (existing && unchanged && data.status !== "ERROR") {
      return existing;
    }
    return this.createCheck(network, wasmHash, method, data.status, data.summary, data.details, data.finished);
  }

  private createCheck(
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
}

function olderThan(date: Date, ms: number): boolean {
  return Date.now() - date.getTime() > ms;
}
