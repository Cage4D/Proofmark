import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import type { RebuildCallbackRequest } from "@proofmark/shared";
import { errorMessage } from "../common/error-utils";
import { githubFetch } from "../common/github";
import { env } from "../config";
import { PrismaService } from "../prisma/prisma.service";
import { readResultJson } from "./rebuild-artifact";
import { VerificationService } from "./verification.service";

const POLL_MS = Number(process.env.REBUILD_POLL_INTERVAL_MS ?? 60_000);
const RUN_LOOKBACK = 30;

type WorkflowRun = {
  id: number;
  name?: string | null;
  display_title?: string | null;
  status: string | null;
  conclusion: string | null;
  html_url?: string | null;
  created_at?: string | null;
  event?: string | null;
};

type WorkflowArtifact = {
  id: number;
  name: string;
  expired?: boolean;
  archive_download_url?: string | null;
};

type RebuildArtifactResult = Partial<RebuildCallbackRequest> & {
  status?: "PASSED" | "FAILED" | "ERROR";
  checkId?: string | null;
  wasmHash?: string | null;
};

/** The run name is "SEP-58 rebuild check=<id> wasm=<hash>". */
function runMatchesCheck(run: WorkflowRun, checkId: string, wasmHash: string): boolean {
  const title = run.display_title ?? run.name ?? "";
  if (!title.includes("check=")) return false;
  return title.includes(`check=${checkId}`) && title.toLowerCase().includes(`wasm=${wasmHash.toLowerCase()}`);
}

/**
 * Fallback when the GitHub repo has no REBUILD_CALLBACK_URL variable: the rebuild
 * workflow still uploads `result.json` as an artifact. Poll the workflow runs and
 * apply the newest result to its check, using the same path as an HMAC callback.
 */
@Injectable()
export class RebuildPollerService implements OnModuleInit, OnModuleDestroy {
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly verification: VerificationService,
  ) {}

  onModuleInit() {
    if (!this.enabled()) return;
    this.timer = setInterval(() => void this.tick(), POLL_MS);
    this.timer.unref?.();
    void this.tick();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private enabled(): boolean {
    const cfg = env();
    return Boolean(cfg.GITHUB_TOKEN && cfg.REBUILD_REPO && !process.env.REBUILD_CALLBACK_URL);
  }

  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.pollQueuedChecks();
    } catch (error) {
      console.error(`[rebuild-poller] ${errorMessage(error)}`);
    } finally {
      this.running = false;
    }
  }

  async pollQueuedChecks(): Promise<void> {
    const checks = await this.prisma.checkRun.findMany({
      where: {
        method: "SEP58_REBUILD",
        status: { in: ["QUEUED", "RUNNING"] },
      },
      orderBy: { createdAt: "asc" },
      take: RUN_LOOKBACK,
    });
    if (checks.length === 0) return;

    const runs = await this.listRuns();
    const completed = runs.filter((r) => r.event === "workflow_dispatch" && r.status === "completed");
    const payloads = new Map<number, RebuildArtifactResult | null>();

    for (const check of checks) {
      if (!check.wasmHash) continue;
      const expectedHash = check.wasmHash.toLowerCase();
      const run = completed.find((r) => runMatchesCheck(r, check.id, expectedHash));
      if (!run) continue;

      let payload = payloads.get(run.id);
      if (payload === undefined) {
        payload = await this.readRunResult(run);
        payloads.set(run.id, payload);
      }
      if (!payload) continue;
      if (payload.status !== "PASSED" && payload.status !== "FAILED" && payload.status !== "ERROR") continue;

      // A result is only valid for the check that asked for it, for the exact
      // code hash that check is about. Anything else is rejected, not guessed.
      if (payload.checkId !== check.id) continue;
      if ((payload.wasmHash ?? "").toLowerCase() !== expectedHash) continue;
      if ((payload.originalHash ?? "").toLowerCase() !== expectedHash) {
        console.error(
          `[rebuild-poller] ignoring result for check ${check.id}: originalHash ${payload.originalHash ?? "missing"} != ${expectedHash}`,
        );
        continue;
      }

      const result: RebuildCallbackRequest = {
        checkId: check.id,
        status: payload.status,
        originalHash: expectedHash,
        rebuiltHash: payload.rebuiltHash,
        image: payload.image,
        sourceSha256: payload.sourceSha256,
        sourceUri: payload.sourceUri,
        runUrl: payload.runUrl ?? run.html_url ?? undefined,
        log: payload.log,
      };
      await this.verification.handleRebuildCallback(result, null, { trusted: true });
    }
  }

  private async listRuns(): Promise<WorkflowRun[]> {
    const cfg = env();
    const response = await githubFetch(
      `/repos/${cfg.REBUILD_REPO}/actions/workflows/${cfg.REBUILD_WORKFLOW}/runs?event=workflow_dispatch&per_page=${RUN_LOOKBACK}`,
    );
    if (!response.ok) return [];
    const json = (await response.json()) as { workflow_runs?: WorkflowRun[] };
    return json.workflow_runs ?? [];
  }

  private async readRunResult(run: WorkflowRun): Promise<RebuildArtifactResult | null> {
    const cfg = env();
    const response = await githubFetch(
      `/repos/${cfg.REBUILD_REPO}/actions/runs/${run.id}/artifacts`,
    );
    if (!response.ok) return null;
    const json = (await response.json()) as { artifacts?: WorkflowArtifact[] };
    const artifact = (json.artifacts ?? []).find(
      (a) => a.name === "rebuild-result" && !a.expired && a.archive_download_url,
    );
    if (!artifact?.archive_download_url) return null;

    const zip = await githubFetch(artifact.archive_download_url);
    if (!zip.ok) return null;
    return parseResult(readResultJson(Buffer.from(await zip.arrayBuffer())));
  }
}

function parseResult(text: string | null): RebuildArtifactResult | null {
  if (!text) return null;
  try {
    return JSON.parse(text) as RebuildArtifactResult;
  } catch {
    return null;
  }
}
