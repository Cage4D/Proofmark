import { Injectable } from "@nestjs/common";
import type { CheckMethod, CheckStatus, Network } from "@proofmark/shared";
import { ApiError } from "../common/api-error";
import { STALENESS_WINDOW_MS } from "../domain/verdict";
import { PrismaService } from "../prisma/prisma.service";
import { GithubAttestationService } from "./github-attestation.service";
import { RebuildDispatcherService } from "./rebuild-dispatcher.service";
import { StellarExpertService } from "./stellar-expert.service";
import { VerdictStoreService } from "./verdict-store.service";
import { asRecord, toInputJson } from "./verification.mappers";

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
      where: { network, wasmHash, status: { in: ["QUEUED", "RUNNING"] } },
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
    await this.verdictStore.refreshVerdict(network, contractId, wasmHash);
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
    if (existing && existing.status === data.status && data.status !== "ERROR") {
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
