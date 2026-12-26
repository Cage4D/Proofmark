import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import type { RebuildCallbackRequest } from "@proofmark/shared";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { errorMessage } from "../common/error-utils";
import { PrismaService } from "../prisma/prisma.service";
import { canRebuildLocally } from "./local-rebuild";
import { VerificationService } from "./verification.service";

const run = promisify(execFile);
const POLL_MS = 5_000;
const REBUILD_TIMEOUT_MS = 30 * 60 * 1000;
const MAX_OUTPUT_BYTES = 20 * 1024 * 1024;

/**
 * Runs queued rebuilds on this machine, one at a time, with the same script that GitHub Actions uses.
 * For local copies only: the hosted API leaves LOCAL_REBUILDS off and never runs other people's builds.
 */
@Injectable()
export class LocalRebuildService implements OnModuleInit, OnModuleDestroy {
  private timer: ReturnType<typeof setInterval> | null = null;
  private busy = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly verification: VerificationService,
  ) {}

  async onModuleInit() {
    if (!(await canRebuildLocally())) return;
    this.timer = setInterval(() => void this.tick(), POLL_MS);
    this.timer.unref?.();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async tick(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      // RUNNING is included because only this service runs rebuilds here, so one we find was cut off by a restart.
      const check = await this.prisma.checkRun.findFirst({
        where: { method: "SEP58_REBUILD", status: { in: ["QUEUED", "RUNNING"] }, wasmHash: { not: null } },
        orderBy: { createdAt: "asc" },
      });
      if (!check?.wasmHash) return;
      await this.prisma.checkRun.update({
        where: { id: check.id },
        data: { status: "RUNNING", summary: "Rebuilding from source on this machine.", startedAt: new Date() },
      });
      console.log(`[proofmark] rebuilding ${check.wasmHash} in Docker. The first one downloads the build image.`);
      const result = await this.rebuild(check.id, check.network, check.wasmHash);
      await this.verification.handleRebuildCallback(result);
      console.log(`[proofmark] rebuild of ${check.wasmHash}: ${result.status}`);
    } catch (error) {
      console.error(`[local-rebuild] ${errorMessage(error)}`);
    } finally {
      this.busy = false;
    }
  }

  protected async rebuild(checkId: string, network: string, wasmHash: string): Promise<RebuildCallbackRequest> {
    const apiDir = process.cwd();
    const outDir = await mkdtemp(join(tmpdir(), "proofmark-result-"));
    const outFile = join(outDir, "result.json");
    try {
      const tsx = createRequire(join(apiDir, "package.json")).resolve("tsx/cli");
      const script = resolve(apiDir, "../../scripts/rebuild.ts");
      const args = [tsx, script, "--wasm-hash", wasmHash, "--network", network, "--check-id", checkId, "--json", outFile];
      // The script exits with 1 when the code doesn't match, so its result file decides, not its exit code.
      const failure = await run(process.execPath, args, { timeout: REBUILD_TIMEOUT_MS, maxBuffer: MAX_OUTPUT_BYTES }).then(() => null, errorMessage);
      const text = await readFile(outFile, "utf8").catch(() => null);
      return text ? toCallback(checkId, wasmHash, JSON.parse(text)) : { checkId, status: "ERROR", originalHash: wasmHash, log: failure ?? "No result." };
    } finally {
      await rm(outDir, { recursive: true, force: true });
    }
  }
}

type RebuildOutput = {
  status: RebuildCallbackRequest["status"];
  originalHash: string;
  rebuiltHash: string | null;
  image: string | null;
  sourceSha256: string | null;
  sourceUri: string | null;
  log: string;
};

function toCallback(checkId: string, wasmHash: string, output: RebuildOutput): RebuildCallbackRequest {
  if (output.originalHash !== wasmHash) throw new Error(`rebuilt ${output.originalHash} instead of ${wasmHash}`);
  return {
    checkId,
    status: output.status,
    originalHash: output.originalHash,
    rebuiltHash: output.rebuiltHash ?? undefined,
    image: output.image ?? undefined,
    sourceSha256: output.sourceSha256 ?? undefined,
    sourceUri: output.sourceUri ?? undefined,
    log: output.log,
  };
}
