import { Injectable } from "@nestjs/common";
import type { RebuildCallbackRequest } from "@proofmark/shared";
import { errorMessage } from "../common/error-utils";
import { githubFetch } from "../common/github";
import { env } from "../config";
import { PrismaService } from "../prisma/prisma.service";
import { canRebuildLocally } from "./local-rebuild";
import { toInputJson } from "./verification.mappers";

const MAX_DISPATCH_ERROR_LEN = 500;
const MAX_CALLBACK_LOG_LEN = 1000;

@Injectable()
export class RebuildDispatcherService {
  constructor(private readonly prisma: PrismaService) {}

  async dispatch(checkId: string, network: string, wasmHash: string, contractId: string | null): Promise<void> {
    const { REBUILD_REPO: repo, REBUILD_WORKFLOW: workflow, GITHUB_TOKEN: token } = env();
    if (!repo || !token) {
      // LocalRebuildService picks up what is queued.
      if (await canRebuildLocally()) return;
      await this.prisma.checkRun.update({
        where: { id: checkId },
        data: {
          status: "ERROR",
          summary: "This copy of Proofmark can't run rebuilds. Start Docker, restart Proofmark, then press Check again.",
          details: toInputJson({ wasmHash, contractId, reason: "runner_not_configured" }),
          finishedAt: new Date(),
        },
      });
      return;
    }

    try {
      const response = await githubFetch(`/repos/${repo}/actions/workflows/${workflow}/dispatches`, {
        method: "POST",
        json: { ref: "main", inputs: { checkId, network, wasmHash } },
      });
      if (!response.ok) {
        const text = await response.text();
        await this.prisma.checkRun.update({
          where: { id: checkId },
          data: {
            status: "ERROR",
            summary: "Could not queue the rebuild.",
            error: text.slice(0, MAX_DISPATCH_ERROR_LEN),
          },
        });
        return;
      }
      await this.prisma.checkRun.update({
        where: { id: checkId },
        data: { status: "QUEUED", summary: "Rebuild queued.", startedAt: new Date() },
      });
    } catch (error) {
      await this.prisma.checkRun.update({
        where: { id: checkId },
        data: {
          status: "ERROR",
          summary: "Could not queue the rebuild.",
          error: errorMessage(error),
        },
      });
    }
  }

  formatCallbackOutcome(payload: RebuildCallbackRequest, fallbackWasmHash: string | null) {
    const isHashMismatch =
      payload.status === "FAILED" &&
      Boolean(payload.originalHash) &&
      Boolean(payload.rebuiltHash) &&
      payload.originalHash !== payload.rebuiltHash;

    const details = {
      originalHash: payload.originalHash ?? fallbackWasmHash,
      rebuiltHash: payload.rebuiltHash ?? null,
      image: payload.image ?? null,
      sourceSha256: payload.sourceSha256 ?? null,
      sourceUri: payload.sourceUri ?? null,
      reason: isHashMismatch ? "hash_mismatch" : undefined,
    };

    const summary =
      payload.status === "PASSED"
        ? "We rebuilt this contract from its published source and got identical code."
        : payload.status === "FAILED"
          ? isHashMismatch
            ? "The rebuilt code did not match the code on-chain."
            : "The rebuild did not pass."
          : "We couldn't finish the rebuild. Try again.";

    return {
      details,
      summary,
      error: payload.log?.slice(0, MAX_CALLBACK_LOG_LEN) ?? null,
    };
  }
}
