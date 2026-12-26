import { Injectable } from "@nestjs/common";
import type { ContractDetail, Network, RebuildCallbackRequest } from "@proofmark/shared";
import { ApiError } from "../common/api-error";
import { isWasmHash, normalizeHash } from "../domain/hash";
import { PrismaService } from "../prisma/prisma.service";
import { CheckRunnerService } from "./check-runner.service";
import { ContractDetailService } from "./contract-detail.service";
import { ContractResolverService } from "./contract-resolver.service";
import { RebuildDispatcherService } from "./rebuild-dispatcher.service";
import { VerdictStoreService } from "./verdict-store.service";
import { asRecord, toContractInfo, toInputJson } from "./verification.mappers";

@Injectable()
export class VerificationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rebuildDispatcher: RebuildDispatcherService,
    private readonly verdictStore: VerdictStoreService,
    private readonly checkRunner: CheckRunnerService,
    private readonly resolver: ContractResolverService,
    private readonly detail: ContractDetailService,
  ) {}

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
      const verdict = resolved.justChecked
        ? await this.verdictStore.currentVerdict(network, contract.contractId, null)
        : await this.verdictStore.storeBuiltInVerdict(network, contract.contractId);
      return { status: "complete" as const, contract: toContractInfo(contract), verdict };
    }

    // "Check again" re-reads metadata from Stellar so cached rows missing fields
    // (e.g. sourceRepo stored before all metadata sections were parsed) are refreshed.
    await this.resolver.refreshWasmMeta(network, contract.wasmHash);

    // Rebuilds that finished in the last day are kept; every other check runs again.
    const running = await this.checkRunner.findActiveCheck(network, contract.wasmHash);
    // Code we met for the first time a moment ago has just been checked.
    if (!running && !resolved.justChecked) await this.checkRunner.runChecks(network, contract.contractId, contract.wasmHash, { forceRebuild: true });

    const active = running ?? (await this.checkRunner.findActiveCheck(network, contract.wasmHash));
    return {
      status: active ? (active.status === "QUEUED" ? ("queued" as const) : ("running" as const)) : ("complete" as const),
      contract: toContractInfo(contract),
      verdict: await this.verdictStore.currentVerdict(network, contract.contractId, contract.wasmHash),
    };
  }

  resolveAndEnsureForGuard(
    network: Network,
    contractId: string,
    known?: { wasmHash: string | null; isBuiltIn: boolean },
  ) {
    return this.resolver.resolveForGuard(network, contractId, known);
  }

  /** Applies a finished rebuild. The caller has already made sure that it came from our own runner. */
  async handleRebuildCallback(payload: RebuildCallbackRequest) {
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
      await this.verdictStore.refreshVerdict(check.network, null, check.wasmHash);
    }
    return { ok: true };
  }
}
