import { Injectable, Optional } from "@nestjs/common";
import type { ContractDetail, Network, RebuildCallbackRequest, Verdict } from "@proofmark/shared";
import { ApiError } from "../common/api-error";
import { isWasmHash, normalizeHash } from "../domain/hash";
import { PrismaService } from "../prisma/prisma.service";
import { StellarService } from "../stellar/stellar.service";
import { CheckRunnerService } from "./check-runner.service";
import { ContractDetailService } from "./contract-detail.service";
import { ContractResolverService } from "./contract-resolver.service";
import { GithubAttestationService } from "./github-attestation.service";
import { RebuildDispatcherService } from "./rebuild-dispatcher.service";
import { StellarExpertService } from "./stellar-expert.service";
import { VerdictStoreService } from "./verdict-store.service";
import { asRecord, toContractInfo, toInputJson } from "./verification.mappers";

@Injectable()
export class VerificationService {
  private readonly rebuildDispatcher: RebuildDispatcherService;
  private readonly verdictStore: VerdictStoreService;
  private readonly checkRunner: CheckRunnerService;
  private readonly resolver: ContractResolverService;
  private readonly detail: ContractDetailService;

  constructor(
    private readonly prisma: PrismaService,
    stellar: StellarService,
    github: GithubAttestationService,
    @Optional() stellarExpert?: StellarExpertService,
    @Optional() rebuildDispatcher?: RebuildDispatcherService,
    @Optional() verdictStore?: VerdictStoreService,
    @Optional() checkRunner?: CheckRunnerService,
    @Optional() resolver?: ContractResolverService,
    @Optional() detail?: ContractDetailService,
  ) {
    const expert = stellarExpert ?? new StellarExpertService();
    this.rebuildDispatcher = rebuildDispatcher ?? new RebuildDispatcherService(prisma);
    this.verdictStore = verdictStore ?? new VerdictStoreService(prisma, stellar);
    this.checkRunner = checkRunner ?? new CheckRunnerService(prisma, github, expert, this.rebuildDispatcher, this.verdictStore);
    this.resolver = resolver ?? new ContractResolverService(prisma, stellar, this.checkRunner, this.verdictStore);
    this.detail = detail ?? new ContractDetailService(prisma, this.verdictStore);
  }

  async getContractDetail(network: Network, id: string): Promise<ContractDetail> {
    const resolved = await this.resolver.resolveContract(network, id);
    return this.detail.buildContractDetail(network, resolved.contractId);
  }

  async getWasmDetail(network: Network, hash: string) {
    const wasmHash = normalizeHash(hash);
    if (!isWasmHash(wasmHash)) throw new ApiError(400, "BAD_REQUEST", "Invalid code hash.");
    const wasm = await this.resolver.ensureWasmRecord(network, wasmHash);
    return this.detail.buildWasmDetail(network, wasm);
  }

  async verifyContract(network: Network, id: string) {
    const resolved = await this.resolver.resolveContract(network, id);
    const contract = await this.prisma.contract.findUniqueOrThrow({
      where: { network_contractId: { network, contractId: resolved.contractId } },
    });
    if (!contract.wasmHash) {
      const verdict = await this.verdictStore.storeBuiltInVerdict(network, contract.contractId);
      return { status: "complete" as const, contract: toContractInfo(contract), verdict };
    }

    // "Check again" re-reads metadata from Stellar so cached rows missing fields
    // (e.g. sourceRepo stored before all metadata sections were parsed) are refreshed.
    await this.resolver.refreshWasmMeta(network, contract.wasmHash);

    const active = await this.checkRunner.findActiveCheck(network, contract.wasmHash);
    if (active) {
      const verdict = await this.verdictStore.currentVerdict(network, contract.contractId, contract.wasmHash);
      const status = active.status === "QUEUED" ? ("queued" as const) : ("running" as const);
      return { status, contract: toContractInfo(contract), verdict };
    }

    const lastRebuild = await this.checkRunner.findLastFinishedRebuild(network, contract.wasmHash);
    if (lastRebuild?.finishedAt && this.checkRunner.isFresh(lastRebuild.finishedAt)) {
      // Keep the last rebuild result, but refresh cheap checks (metadata, SEP-55 + commit, Stellar Expert).
      await this.checkRunner.runChecks(network, contract.contractId, contract.wasmHash, { forceRebuild: true });
      const verdict = await this.verdictStore.currentVerdict(network, contract.contractId, contract.wasmHash);
      const fresh = await this.prisma.contract.findUniqueOrThrow({
        where: { network_contractId: { network, contractId: contract.contractId } },
      });
      return { status: "complete" as const, contract: toContractInfo(fresh), verdict };
    }

    await this.checkRunner.runChecks(network, contract.contractId, contract.wasmHash, { forceRebuild: true });
    const verdict = await this.verdictStore.currentVerdict(network, contract.contractId, contract.wasmHash);
    const latest = await this.checkRunner.findLatestCheckRun(network, contract.wasmHash);
    const status =
      latest?.status === "RUNNING"
        ? ("running" as const)
        : latest?.status === "QUEUED"
          ? ("queued" as const)
          : ("complete" as const);
    return { status, contract: toContractInfo(contract), verdict };
  }

  resolveAndEnsureForGuard(
    network: Network,
    contractId: string,
    known?: { wasmHash: string | null; isBuiltIn: boolean },
  ) {
    return this.resolver.resolveForGuard(network, contractId, known);
  }

  async handleRebuildCallback(
    payload: RebuildCallbackRequest,
    signature?: string | null,
    options?: { trusted?: boolean },
  ) {
    if (!options?.trusted) this.rebuildDispatcher.verifyCallbackSignature(payload, signature);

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
        const wasm = await this.prisma.wasm.findUnique({ where: { hash: check.wasmHash } });
        const currentBuild = asRecord(wasm?.build) ?? {};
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
      await this.verdictStore.refreshVerdict(check.network as Network, null, check.wasmHash);
    }
    return { ok: true };
  }

  async handleRebuildError(checkId: string, message: string) {
    const check = await this.prisma.checkRun.findUnique({ where: { id: checkId } });
    if (!check) throw new ApiError(404, "NOT_FOUND", "Check not found.");
    if (check.status === "PASSED" || check.status === "FAILED") return { ok: true };
    await this.prisma.checkRun.update({
      where: { id: check.id },
      data: {
        status: "ERROR",
        summary: "We couldn't finish the rebuild. Try again.",
        error: message.slice(0, 1000),
        finishedAt: new Date(),
      },
    });
    return { ok: true };
  }

  buildContractDetail(network: Network, contractId: string): Promise<ContractDetail> {
    return this.detail.buildContractDetail(network, contractId);
  }

  currentVerdict(network: Network, contractId: string | null, wasmHash: string | null): Promise<Verdict> {
    return this.verdictStore.currentVerdict(network, contractId, wasmHash);
  }
}
