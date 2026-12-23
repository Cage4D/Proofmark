import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import type { RebuildCallbackRequest } from "@proofmark/shared";
import { errorMessage } from "../common/error-utils";
import { env } from "../config";
import { PrismaService } from "../prisma/prisma.service";
import { RebuildDispatcherService } from "./rebuild-dispatcher.service";
import { VerificationService } from "./verification.service";

const GITHUB_API_BASE = "https://api.github.com";
const USER_AGENT = "proofmark";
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
    private readonly dispatcher: RebuildDispatcherService,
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
      if (payload.status === "ERROR") {
        await this.verification.handleRebuildError(check.id, result.log ?? "The rebuild did not finish.");
      } else {
        await this.verification.handleRebuildCallback(result, null, { trusted: true });
      }
    }
  }

  private async listRuns(): Promise<WorkflowRun[]> {
    const cfg = env();
    const response = await this.github(
      `${GITHUB_API_BASE}/repos/${cfg.REBUILD_REPO}/actions/workflows/${cfg.REBUILD_WORKFLOW}/runs?event=workflow_dispatch&per_page=${RUN_LOOKBACK}`,
    );
    if (!response.ok) return [];
    const json = (await response.json()) as { workflow_runs?: WorkflowRun[] };
    return json.workflow_runs ?? [];
  }

  private async readRunResult(run: WorkflowRun): Promise<RebuildArtifactResult | null> {
    const cfg = env();
    const response = await this.github(
      `${GITHUB_API_BASE}/repos/${cfg.REBUILD_REPO}/actions/runs/${run.id}/artifacts`,
    );
    if (!response.ok) return null;
    const json = (await response.json()) as { artifacts?: WorkflowArtifact[] };
    const artifact = (json.artifacts ?? []).find(
      (a) => a.name === "rebuild-result" && !a.expired && a.archive_download_url,
    );
    if (!artifact?.archive_download_url) return null;

    const zip = await this.github(artifact.archive_download_url);
    if (!zip.ok) return null;
    const bytes = Buffer.from(await zip.arrayBuffer());
    const result = await this.readResultJson(bytes);
    return result;
  }

  private async readResultJson(zip: Buffer): Promise<RebuildArtifactResult | null> {
    // The artifact is a zip holding result.json (deflate, stored or empty).
    const { inflateRawSync } = await import("node:zlib");
    const text = extractFirstJson(zip, inflateRawSync);
    if (!text) return null;
    try {
      return JSON.parse(text) as RebuildArtifactResult;
    } catch {
      return null;
    }
  }

  private github(url: string): Promise<Response> {
    return fetch(url, {
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${env().GITHUB_TOKEN}`,
        "User-Agent": USER_AGENT,
      },
    });
  }
}

/**
 * Read `result.json` out of the artifact zip. GitHub's uploader writes entries
 * with a data descriptor (sizes are 0 in the local header), so the compressed
 * size has to come from the central directory.
 */
export function extractFirstJson(zip: Buffer, inflateRaw: (input: Buffer) => Buffer): string | null {
  const eocd = findEndOfCentralDirectory(zip);
  if (eocd < 0 || eocd + 22 > zip.length) return extractFromLocalHeaders(zip, inflateRaw);

  const entries = zip.readUInt16LE(eocd + 10);
  let cd = zip.readUInt32LE(eocd + 16);
  for (let n = 0; n < entries && cd + 46 <= zip.length; n++) {
    if (zip.readUInt32LE(cd) !== 0x02014b50) break;
    const method = zip.readUInt16LE(cd + 10);
    const compressedSize = zip.readUInt32LE(cd + 20);
    const nameLen = zip.readUInt16LE(cd + 28);
    const extraLen = zip.readUInt16LE(cd + 30);
    const commentLen = zip.readUInt16LE(cd + 32);
    const localOffset = zip.readUInt32LE(cd + 42);
    const name = zip.subarray(cd + 46, cd + 46 + nameLen).toString("utf8");
    if (name === "result.json" && zip.readUInt32LE(localOffset) === 0x04034b50) {
      const localNameLen = zip.readUInt16LE(localOffset + 26);
      const localExtraLen = zip.readUInt16LE(localOffset + 28);
      const start = localOffset + 30 + localNameLen + localExtraLen;
      const data = zip.subarray(start, start + compressedSize);
      return inflateEntry(data, method, inflateRaw);
    }
    cd += 46 + nameLen + extraLen + commentLen;
  }
  return extractFromLocalHeaders(zip, inflateRaw);
}

function findEndOfCentralDirectory(zip: Buffer): number {
  const oldest = Math.max(0, zip.length - 22 - 0xffff);
  for (let i = zip.length - 22; i >= oldest; i--) {
    if (zip.readUInt32LE(i) === 0x06054b50) return i;
  }
  return -1;
}

function extractFromLocalHeaders(zip: Buffer, inflateRaw: (input: Buffer) => Buffer): string | null {
  for (let i = 0; i < zip.length - 4; i++) {
    if (zip[i] !== 0x50 || zip[i + 1] !== 0x4b || zip[i + 2] !== 0x03 || zip[i + 3] !== 0x04) continue;
    const method = zip.readUInt16LE(i + 8);
    const compressedSize = zip.readUInt32LE(i + 18);
    const nameLen = zip.readUInt16LE(i + 26);
    const extraLen = zip.readUInt16LE(i + 28);
    const name = zip.subarray(i + 30, i + 30 + nameLen).toString("utf8");
    if (name !== "result.json") continue;
    const start = i + 30 + nameLen + extraLen;
    const end = compressedSize > 0 ? start + compressedSize : zip.length;
    return inflateEntry(zip.subarray(start, end), method, inflateRaw);
  }
  return null;
}

function inflateEntry(data: Buffer, method: number, inflateRaw: (input: Buffer) => Buffer): string | null {
  try {
    if (method === 0) return data.toString("utf8");
    if (method === 8) return inflateRaw(data).toString("utf8");
    return null;
  } catch {
    return null;
  }
}
