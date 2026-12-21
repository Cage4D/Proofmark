/**
 * SEP-58 rebuild runner (the verifier side of Proofmark).
 *
 * Fetches a contract's Wasm from Stellar RPC, reads its SEP-58 build metadata
 * out of the `contractmetav0` section, downloads the source archive recorded
 * by `source_uri`, checks it against `source_sha256`, rebuilds it in the
 * digest-pinned Stellar CLI image recorded by `bldimg`, and compares the
 * SHA-256 of the rebuilt Wasm with the hash that is live on-chain.
 *
 * It works the same locally (Docker on your machine) and in GitHub Actions
 * (`.github/workflows/rebuild.yml`). Pass `--check-id` and `--callback` to
 * post the signed result to the API's `/v1/internal/rebuild-callback`.
 *
 * Standalone:
 *   pnpm --filter @proofmark/api exec tsx ../../scripts/rebuild.ts \
 *     --wasm-hash <hex> --network testnet --json result.json
 *
 * As a worker for a queued check (needs the API running):
 *   pnpm worker:rebuild --check <checkId>
 */
import { spawnSync } from "node:child_process";
import { createHmac } from "node:crypto";
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as StellarSdk from "@stellar/stellar-sdk";
import { sha256Hex } from "../apps/api/src/domain/hash";
import { parseContractMeta, parseMetaEntriesFromWasm } from "../apps/api/src/domain/meta";
import { buildInvocationArgs, isMultiArchManifest, pickBuiltWasm, replayMetaEntries, validateSep58 } from "../apps/api/src/domain/sep58";

const TESTNET_RPC = "https://soroban-testnet.stellar.org";
const MAINNET_RPC = "https://mainnet.sorobanrpc.com";
const MAX_ARCHIVE_BYTES = 50 * 1024 * 1024;
const STEP_TIMEOUT_MS = 60_000;
const BUILD_TIMEOUT_MS = 15 * 60_000;
const MAX_LOG_LINES = 200;
const MAX_LOG_LINE_LENGTH = 500;
const MAX_SPAWN_BUFFER_BYTES = 64 * 1024 * 1024;

export type RebuildStatus = "PASSED" | "FAILED" | "ERROR";

export type RebuildResult = {
  status: RebuildStatus;
  originalHash: string;
  rebuiltHash: string | null;
  image: string | null;
  sourceSha256: string | null;
  sourceUri: string | null;
  reason?: string;
  log: string;
};

export type RunRebuildOptions = {
  wasmHash: string;
  network?: "testnet" | "mainnet";
  /** Use a local archive instead of downloading `source_uri` (still hash-checked). */
  archivePath?: string;
  rpcUrl?: string;
  onLog?: (line: string) => void;
};

type StepOutcome<T> = { ok: true; value: T } | { ok: false; reason: string };

function rpcUrlFor(network: "testnet" | "mainnet"): string {
  if (network === "mainnet") return MAINNET_RPC;
  return process.env.STELLAR_RPC_URL || TESTNET_RPC;
}

class RunnerLog {
  private lines: string[] = [];
  constructor(private readonly onLog?: (line: string) => void) {}

  line(text: string) {
    for (const raw of text.split(/\r?\n/)) {
      const trimmed = raw.trimEnd();
      if (!trimmed) continue;
      const line = trimmed.length > MAX_LOG_LINE_LENGTH ? `${trimmed.slice(0, MAX_LOG_LINE_LENGTH)}…` : trimmed;
      this.lines.push(line);
      if (this.lines.length > MAX_LOG_LINES) this.lines.shift();
      this.onLog?.(line);
    }
  }

  get text(): string {
    return this.lines.join("\n");
  }
}

/**
 * Ask the registry for the exact manifest named by `bldimg` and require it to
 * be a single-architecture image manifest (not a manifest list / image index).
 * SEP-58 forbids multi-arch digests because they resolve to different images
 * on different machines.
 */
async function verifyPinnedImage(image: string): Promise<{ ok: true } | { ok: false; reason: string; detail: string }> {
  const m = /^docker\.io\/([^:@]+)(?::[^@]+)?@sha256:([0-9a-f]{64})$/.exec(image);
  if (!m) return { ok: false, reason: "invalid_image_ref", detail: "bldimg is not a digest-pinned docker.io image." };
  const [, repo, digest] = m;
  const fail = (reason: string, detail: string) => ({ ok: false as const, reason, detail });
  try {
    const tokenRes = await fetch(
      `https://auth.docker.io/token?service=registry.docker.io&scope=repository:${repo}:pull`,
      { signal: AbortSignal.timeout(STEP_TIMEOUT_MS) },
    );
    if (!tokenRes.ok) return fail("image_manifest_unavailable", `registry token request failed: HTTP ${tokenRes.status}`);
    const { token } = (await tokenRes.json()) as { token?: string };
    if (!token) return fail("image_manifest_unavailable", "registry returned no anonymous pull token.");
    const res = await fetch(`https://registry-1.docker.io/v2/${repo}/manifests/sha256:${digest}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: [
          "application/vnd.oci.image.index.v1+json",
          "application/vnd.docker.distribution.manifest.list.v2+json",
          "application/vnd.oci.image.manifest.v1+json",
          "application/vnd.docker.distribution.manifest.v2+json",
        ].join(", "),
      },
      signal: AbortSignal.timeout(STEP_TIMEOUT_MS),
    });
    const text = await res.text();
    if (!res.ok) return fail("image_manifest_unavailable", `registry manifest request failed: HTTP ${res.status}`);
    if (sha256Hex(Buffer.from(text)) !== digest) {
      return fail("image_digest_mismatch", "registry returned a manifest whose SHA-256 differs from the pinned digest.");
    }
    let manifest: unknown;
    try {
      manifest = JSON.parse(text);
    } catch {
      return fail("image_manifest_unavailable", "registry returned a non-JSON manifest.");
    }
    if (isMultiArchManifest(manifest)) {
      return fail("multi_arch_image", "bldimg points at a multi-arch manifest list; a single-architecture digest is required.");
    }
    return { ok: true };
  } catch (e) {
    return fail("image_manifest_unavailable", `registry request failed: ${e instanceof Error ? e.message : String(e)}`);
  }
}

function run(cmd: string, args: string[], timeout: number): { ok: boolean; stdout: string; stderr: string; error?: string } {
  const res = spawnSync(cmd, args, { encoding: "utf8", timeout, maxBuffer: MAX_SPAWN_BUFFER_BYTES });
  if (res.error) return { ok: false, stdout: res.stdout ?? "", stderr: res.stderr ?? "", error: res.error.message };
  return { ok: res.status === 0, stdout: res.stdout ?? "", stderr: res.stderr ?? "" };
}

async function fetchOnChainWasm(network: "testnet" | "mainnet", originalHash: string, log: RunnerLog): Promise<StepOutcome<Buffer>> {
  const rpcUrl = rpcUrlFor(network);
  const server = new StellarSdk.rpc.Server(rpcUrl, { allowHttp: rpcUrl.startsWith("http://") });
  let wasm: Buffer;
  try {
    wasm = await server.getContractWasmByHash(Buffer.from(originalHash, "hex"));
  } catch (e) {
    log.line(`fetch wasm failed: ${e instanceof Error ? e.message : String(e)}`);
    return { ok: false, reason: "wasm_not_found" };
  }
  if (sha256Hex(wasm) !== originalHash) {
    log.line("RPC returned Wasm whose SHA-256 does not equal the requested hash.");
    return { ok: false, reason: "wasm_hash_mismatch" };
  }
  log.line(`Fetched ${originalHash} (${wasm.length} bytes) from ${network}.`);
  return { ok: true, value: wasm };
}

async function obtainSourceArchive(
  archiveDest: string,
  sourceSha256: string,
  sourceUri: string | null,
  localArchivePath: string | undefined,
  log: RunnerLog,
): Promise<StepOutcome<void>> {
  if (localArchivePath) {
    writeFileSync(archiveDest, readFileSync(localArchivePath));
    log.line(`Using local archive ${localArchivePath}.`);
  } else {
    if (!sourceUri) {
      log.line("No source_uri in metadata and no local archive supplied.");
      return { ok: false, reason: "source_unavailable" };
    }
    if (!/^https:\/\//i.test(sourceUri)) {
      log.line("source_uri must be an https URL.");
      return { ok: false, reason: "source_uri_not_https" };
    }
    let res: Response;
    try {
      res = await fetch(sourceUri, { redirect: "follow" });
    } catch (e) {
      log.line(`download failed: ${e instanceof Error ? e.message : String(e)}`);
      return { ok: false, reason: "source_download_failed" };
    }
    if (!res.ok) {
      log.line(`download failed: HTTP ${res.status} from ${sourceUri}`);
      return { ok: false, reason: "source_download_failed" };
    }
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length > MAX_ARCHIVE_BYTES) {
      log.line(`archive too large: ${bytes.length} bytes`);
      return { ok: false, reason: "source_too_large" };
    }
    writeFileSync(archiveDest, bytes);
    log.line(`Downloaded ${bytes.length} bytes from ${sourceUri}.`);
  }

  const archiveSha = sha256Hex(readFileSync(archiveDest));
  if (archiveSha !== sourceSha256) {
    log.line(`archive sha256 ${archiveSha} does not match recorded source_sha256 ${sourceSha256}`);
    return { ok: false, reason: "source_archive_mismatch" };
  }
  log.line(`Source archive matches source_sha256 ${sourceSha256}.`);
  return { ok: true, value: undefined };
}

function extractSafeArchive(archivePath: string, workDir: string, log: RunnerLog): StepOutcome<string> {
  const listing = run("tar", ["-tvzf", archivePath], STEP_TIMEOUT_MS);
  if (!listing.ok) {
    log.line("archive is not a readable .tar.gz");
    return { ok: false, reason: "source_archive_unreadable" };
  }
  const verboseLines = listing.stdout.split("\n").filter(Boolean);
  if (verboseLines.some((l) => /^[lh]/.test(l.trimStart()))) {
    log.line("archive contains links; refusing to extract.");
    return { ok: false, reason: "source_archive_has_links" };
  }
  const names = run("tar", ["-tzf", archivePath], STEP_TIMEOUT_MS);
  const entriesInArchive = names.stdout.split("\n").filter(Boolean).map((n) => n.replace(/^\.\//, "").replace(/\/+$/, ""));
  const tops = new Set(entriesInArchive.map((n) => n.split("/")[0]));
  const unsafe = entriesInArchive.some((n) => n.startsWith("/") || n.split("/").some((seg) => seg === ".."));
  if (!names.ok || entriesInArchive.length === 0 || tops.size !== 1 || unsafe) {
    log.line("archive must contain a single top-level directory and no '..' or absolute paths.");
    return { ok: false, reason: "source_archive_layout" };
  }
  const topDir = [...tops][0];
  const extractDir = join(workDir, "source");
  mkdirSync(extractDir);
  const extracted = run("tar", ["-xzf", archivePath, "-C", extractDir, "--no-same-owner", "--no-same-permissions"], STEP_TIMEOUT_MS);
  if (!extracted.ok) {
    log.line(`extract failed: ${extracted.stderr.slice(0, 300)}`);
    return { ok: false, reason: "source_extract_failed" };
  }
  const srcDir = join(extractDir, topDir);
  if (!statSync(srcDir).isDirectory()) {
    log.line("top-level archive entry is not a directory.");
    return { ok: false, reason: "source_archive_layout" };
  }
  // The image's build user may differ from the host user that extracted the
  // archive; cargo needs to write target/ inside the mounted source.
  const chmod = run("chmod", ["-R", "a+rwX", srcDir], STEP_TIMEOUT_MS);
  if (!chmod.ok) {
    log.line(`chmod failed: ${chmod.stderr.slice(0, 200)}`);
    return { ok: false, reason: "source_extract_failed" };
  }
  return { ok: true, value: srcDir };
}

function resolveImageToolchain(image: string, log: RunnerLog): StepOutcome<string> {
  const toolchainRes = run("docker", ["run", "--rm", "--entrypoint", "rustup", image, "default"], STEP_TIMEOUT_MS);
  const toolchain = toolchainRes.stdout.trim().split(/\s+/)[0];
  if (!toolchainRes.ok || !toolchain) {
    log.line(`could not resolve toolchain: ${(toolchainRes.error ?? toolchainRes.stderr).slice(0, 300)}`);
    return { ok: false, reason: "toolchain_resolve_failed" };
  }
  log.line(`Toolchain: ${toolchain}`);
  return { ok: true, value: toolchain };
}

/**
 * Rebuild the Wasm for `wasmHash` from its recorded source and compare hashes.
 * Never throws for expected verification failures; they come back as ERROR or
 * FAILED so the caller can post them to the callback.
 */
export async function runRebuild(opts: RunRebuildOptions): Promise<RebuildResult> {
  const network = opts.network ?? "testnet";
  const originalHash = opts.wasmHash;
  const log = new RunnerLog(opts.onLog);
  let image: string | null = null;
  let sourceSha256: string | null = null;
  let sourceUri: string | null = null;
  let workDir: string | null = null;

  const finish = (status: RebuildStatus, extra: Partial<RebuildResult> = {}): RebuildResult => ({
    status,
    originalHash,
    rebuiltHash: extra.rebuiltHash ?? null,
    image: extra.image ?? image,
    sourceSha256: extra.sourceSha256 ?? sourceSha256,
    sourceUri: extra.sourceUri ?? sourceUri,
    reason: extra.reason,
    log: log.text,
  });

  try {
    const fetched = await fetchOnChainWasm(network, originalHash, log);
    if (!fetched.ok) return finish("ERROR", { reason: fetched.reason });

    const entries = parseMetaEntriesFromWasm(fetched.value);
    const parsed = parseContractMeta(entries);
    const validation = validateSep58(parsed);
    log.line(`Contract metadata entries: ${entries.map((e) => e.key).join(", ") || "(none)"}`);
    if (!validation.ok) {
      for (const problem of validation.problems) log.line(problem);
      return finish("ERROR", { reason: "invalid_sep58_metadata" });
    }
    const build = validation.build;
    image = build.bldimg;
    sourceSha256 = build.source_sha256;
    sourceUri = build.source_uri;

    const pinned = await verifyPinnedImage(image);
    if (!pinned.ok) {
      log.line(pinned.detail);
      return finish("ERROR", { reason: pinned.reason });
    }
    log.line(`Image digest verified as a single-architecture manifest: ${image}`);

    workDir = mkdtempSync(join(tmpdir(), "proofmark-rebuild-"));
    const archivePath = join(workDir, "source.tar.gz");
    const archive = await obtainSourceArchive(archivePath, sourceSha256, sourceUri, opts.archivePath, log);
    if (!archive.ok) return finish("ERROR", { reason: archive.reason });

    const extracted = extractSafeArchive(archivePath, workDir, log);
    if (!extracted.ok) return finish("ERROR", { reason: extracted.reason });
    const srcDir = extracted.value;

    const toolchain = resolveImageToolchain(image, log);
    if (!toolchain.ok) return finish("ERROR", { reason: toolchain.reason });

    const invocation = buildInvocationArgs(build, replayMetaEntries(entries));
    log.line(`docker run ${image} ${invocation.join(" ")}`);
    const built = run(
      "docker",
      ["run", "--rm", "-v", `${srcDir}:/source`, "-w", "/source", "-e", `RUSTUP_TOOLCHAIN=${toolchain.value}`, image, ...invocation],
      BUILD_TIMEOUT_MS,
    );
    log.line(built.stdout);
    log.line(built.stderr);
    if (!built.ok) {
      log.line(`build failed${built.error ? `: ${built.error}` : ""}`);
      return finish("ERROR", { reason: "build_failed" });
    }

    const builtWasm = pickBuiltWasm(listFiles(srcDir));
    if (!builtWasm) {
      log.line("could not find a single release .wasm in the build output.");
      return finish("ERROR", { reason: "wasm_not_found" });
    }
    const rebuiltHash = sha256Hex(readFileSync(join(srcDir, builtWasm)));
    log.line(`Original: ${originalHash}`);
    log.line(`Rebuilt:  ${rebuiltHash}`);
    if (rebuiltHash === originalHash) {
      log.line("Hashes match: the source rebuilds the code that is on-chain.");
      return finish("PASSED", { rebuiltHash });
    }
    log.line("Hashes differ: the source does not build the code that is on-chain.");
    return finish("FAILED", { rebuiltHash, reason: "hash_mismatch" });
  } catch (e) {
    log.line(`rebuild error: ${e instanceof Error ? e.message : String(e)}`);
    return finish("ERROR", { reason: "unexpected_error" });
  } finally {
    if (workDir) {
      // The build runs as the image's user, which may own files the host user
      // cannot unlink. Re-open permissions before cleaning up, and never let
      // cleanup turn a finished verification into an error.
      try {
        run("chmod", ["-R", "a+rwX", workDir], STEP_TIMEOUT_MS);
        rmSync(workDir, { recursive: true, force: true });
      } catch {
        // leave the temp directory behind rather than lose the result
      }
    }
  }
}

function listFiles(root: string): string[] {
  const out: string[] = [];
  const walk = (dir: string, prefix: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(join(dir, entry.name), rel);
      else if (entry.isFile()) out.push(rel);
    }
  };
  walk(root, "");
  return out;
}

export type RebuildCallbackPayload = {
  checkId: string;
  status: RebuildStatus;
  originalHash: string;
  rebuiltHash?: string;
  image?: string;
  sourceSha256?: string;
  sourceUri?: string;
  runUrl?: string;
  log?: string;
};

export async function postRebuildCallback(callbackUrl: string, secret: string, payload: RebuildCallbackPayload): Promise<void> {
  // Only defined string fields are sent, in this key order, and the signature
  // covers the exact serialized body (the API re-serializes the parsed body).
  const body: Record<string, string> = {};
  for (const key of ["checkId", "status", "originalHash", "rebuiltHash", "image", "sourceSha256", "sourceUri", "runUrl", "log"] as const) {
    const value = payload[key];
    if (typeof value === "string") body[key] = value;
  }
  const text = JSON.stringify(body);
  const signature = createHmac("sha256", secret).update(text).digest("hex");
  const res = await fetch(callbackUrl, {
    method: "POST",
    headers: { "content-type": "application/json", "x-proofmark-signature": signature },
    body: text,
  });
  if (!res.ok) {
    throw new Error(`callback failed: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
  }
}

export function parseArgs(argv: string[]): Record<string, string> {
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
  const wasmHash = (args["wasm-hash"] ?? "").toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(wasmHash)) {
    console.error("usage: rebuild.ts --wasm-hash <64-hex> [--network testnet] [--archive path] [--json out.json] [--check-id id --callback url]");
    process.exit(2);
  }
  const network = args.network === "mainnet" ? "mainnet" : "testnet";
  const result = await runRebuild({
    wasmHash,
    network,
    archivePath: args.archive,
    onLog: (line) => console.error(`[rebuild] ${line}`),
  });
  const output = JSON.stringify(result, null, 2);
  if (args.json) writeFileSync(args.json, output + "\n");
  console.log(output);

  if (args.callback && args["check-id"]) {
    const secret = args["callback-secret"] ?? process.env.REBUILD_CALLBACK_SECRET ?? "";
    if (!secret) {
      console.error("missing callback secret (--callback-secret or REBUILD_CALLBACK_SECRET)");
      process.exit(1);
    }
    await postRebuildCallback(args.callback, secret, {
      checkId: args["check-id"],
      status: result.status,
      originalHash: result.originalHash,
      rebuiltHash: result.rebuiltHash ?? undefined,
      image: result.image ?? undefined,
      sourceSha256: result.sourceSha256 ?? undefined,
      sourceUri: result.sourceUri ?? undefined,
      runUrl: args["run-url"],
      log: result.log,
    });
    console.error(`[rebuild] posted ${result.status} for check ${args["check-id"]}`);
  }
  process.exit(result.status === "PASSED" ? 0 : 1);
}

const invokedDirectly = process.argv[1] && /(^|\/)rebuild\.ts$/.test(process.argv[1]);
if (invokedDirectly) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
