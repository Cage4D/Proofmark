/**
 * Local rebuild worker: takes a queued SEP58_REBUILD check, runs the same
 * SEP-58 rebuild as `.github/workflows/rebuild.yml` against local Docker, and
 * posts the signed result to the API's rebuild callback.
 *
 *   pnpm worker:rebuild --check <checkId>
 *
 * Reads `apps/api/.env` for DATABASE_URL, PUBLIC_API_URL and
 * REBUILD_CALLBACK_SECRET. The API must be running so the callback can land.
 */
import { createRequire } from "node:module";
import { resolve } from "node:path";
import dotenv from "dotenv";
import { runRebuild } from "./rebuild";
import { postRebuildCallback } from "./rebuild-callback";

const ROOT = resolve(__dirname, "..");

function parseArgs(argv: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith("--")) continue;
    const key = arg.slice(2);
    const next = argv[i + 1];
    if (next !== undefined && !next.startsWith("--")) {
      out[key] = next;
      i++;
    } else {
      out[key] = "true";
    }
  }
  return out;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const checkId = args.check;
  if (!checkId) {
    console.error("usage: pnpm worker:rebuild --check <checkId>");
    process.exit(2);
  }

  dotenv.config({ path: resolve(ROOT, "apps/api/.env"), quiet: true });
  const apiUrl = (process.env.PUBLIC_API_URL ?? "http://127.0.0.1:4000").replace(/\/+$/, "");
  const secret = process.env.REBUILD_CALLBACK_SECRET ?? "";
  if (!secret) {
    console.error("REBUILD_CALLBACK_SECRET is not set in apps/api/.env. The API will reject callbacks.");
    process.exit(1);
  }

  // Prisma lives in the api workspace's node_modules.
  const requireApi = createRequire(resolve(ROOT, "apps/api/package.json"));
  const { PrismaClient } = requireApi("@prisma/client") as typeof import("@prisma/client");
  const prisma = new PrismaClient();

  try {
    const check = await prisma.checkRun.findUnique({ where: { id: checkId } });
    if (!check) {
      console.error(`Check ${checkId} not found.`);
      process.exit(1);
    }
    if (check.method !== "SEP58_REBUILD") {
      console.error(`Check ${checkId} is ${check.method}, not SEP58_REBUILD.`);
      process.exit(1);
    }
    if (check.status === "PASSED" || check.status === "FAILED") {
      console.log(`Check ${checkId} is already ${check.status}; nothing to do.`);
      return;
    }
    if (!check.wasmHash) {
      console.error(`Check ${checkId} has no wasmHash.`);
      process.exit(1);
    }

    await prisma.checkRun.update({
      where: { id: checkId },
      data: { status: "RUNNING", startedAt: new Date(), summary: "Rebuilding from source in the pinned image.", error: null },
    });
    console.log(`Rebuilding ${check.wasmHash} (${check.network}) for check ${checkId}…`);

    const result = await runRebuild({
      wasmHash: check.wasmHash,
      network: check.network === "mainnet" ? "mainnet" : "testnet",
      onLog: (line) => console.error(`[rebuild] ${line}`),
    });

    await postRebuildCallback(`${apiUrl}/v1/internal/rebuild-callback`, secret, {
      checkId,
      status: result.status,
      originalHash: result.originalHash,
      rebuiltHash: result.rebuiltHash ?? undefined,
      image: result.image ?? undefined,
      sourceSha256: result.sourceSha256 ?? undefined,
      sourceUri: result.sourceUri ?? undefined,
      log: result.log,
    });
    console.log(`Check ${checkId}: ${result.status}${result.reason ? ` (${result.reason})` : ""}`);
    if (result.rebuiltHash) console.log(`rebuilt wasm sha256: ${result.rebuiltHash}`);
    process.exitCode = result.status === "PASSED" ? 0 : 1;
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
