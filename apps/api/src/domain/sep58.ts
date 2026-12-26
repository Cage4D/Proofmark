import type { ParsedMeta } from "./meta";

/**
 * SEP-58 build-environment vocabulary checks and rebuild invocation
 * reconstruction. The rebuild runner (`scripts/rebuild.ts`) executes what this
 * module returns, so everything here is pure and unit-tested.
 */

/** Only the pinned Stellar CLI image may run on a rebuild worker. */
export const ALLOWED_BLDIMG = /^docker\.io\/stellar\/stellar-cli(?::[A-Za-z0-9_.-]+)?@sha256:[0-9a-f]{64}$/;
export const SHA256_PATTERN = /^[0-9a-f]{64}$/;
export const SOURCE_URI_PATTERN = /^[a-zA-Z][a-zA-Z0-9+.-]*:\S+$/;

export const DEFAULT_BLDARG = ["contract", "build"] as const;

/** Options that choose what to build. Anything else (output paths, other commands) has no place in a proof. */
const ALLOWED_BLDOPT = /^--(locked|optimize|all-features|no-default-features|(package|features|profile|manifest-path)=.+)$/;

const MAX_ARGS = 32;
const MAX_ARG_LENGTH = 256;

export type Sep58Build = NonNullable<ParsedMeta["sep58"]>;

export type Sep58Validation =
  | { ok: true; build: Sep58Build }
  | { ok: false; problems: string[] };

export function validateSep58(meta: ParsedMeta): Sep58Validation {
  const problems: string[] = [];
  const build = meta.sep58;
  if (!build) return { ok: false, problems: ["No bldimg/source_sha256 metadata."] };

  if (!ALLOWED_BLDIMG.test(build.bldimg)) {
    problems.push("bldimg is not a digest-pinned docker.io/stellar/stellar-cli image.");
  }
  if (!SHA256_PATTERN.test(build.source_sha256)) {
    problems.push("source_sha256 is not a SHA-256 hex digest.");
  }
  if (build.source_uri !== null && !SOURCE_URI_PATTERN.test(build.source_uri)) {
    problems.push("source_uri is not a valid URI.");
  }
  if (build.bldarg.length > MAX_ARGS || build.bldopt.length > MAX_ARGS) {
    problems.push("Too many build arguments.");
  }
  if (build.bldarg.length > 0 && build.bldarg.join(" ") !== DEFAULT_BLDARG.join(" ")) {
    problems.push("bldarg must be `contract build`.");
  }
  for (const opt of build.bldopt) {
    if (opt.length > MAX_ARG_LENGTH || /[\r\n\0]/.test(opt) || !ALLOWED_BLDOPT.test(opt)) {
      problems.push(`Invalid bldopt entry: ${JSON.stringify(opt.slice(0, 40))}`);
    }
  }
  return problems.length === 0 ? { ok: true, build } : { ok: false, problems };
}

/** `bldarg` entries, or the SEP-58 default `contract build` when absent. */
export function resolveBldArg(build: Sep58Build): string[] {
  return build.bldarg.length > 0 ? build.bldarg : [...DEFAULT_BLDARG];
}

/**
 * Metadata entries that must be replayed as `--meta key=value` flags so the
 * rebuilt `contractmetav0` section matches the original byte for byte.
 * `rsver`, `rssdkver`, `cliver` and friends come from the toolchain itself.
 * Order is preserved because `stellar contract build` writes the user `--meta`
 * entries in the order they were passed.
 */
export const REPLAYED_META_KEYS = ["source_repo", "home_domain", "bldimg", "source_sha256", "source_uri", "bldopt", "bldarg"] as const;

export function replayMetaEntries(entries: Array<{ key: string; value: string }>): Array<[string, string]> {
  const allowed = new Set<string>(REPLAYED_META_KEYS);
  return entries
    .filter((e) => allowed.has(e.key))
    .map((e) => [e.key, e.value] as [string, string]);
}

/**
 * Arguments passed to the build image's entry point: `bldarg... bldopt...
 * --meta ...`. `docker run <image> <these>` behaves as `stellar <these>`.
 */
export function buildInvocationArgs(build: Sep58Build, replayMeta: Array<[string, string]>): string[] {
  const args = [...resolveBldArg(build), ...build.bldopt];
  for (const [key, value] of replayMeta) {
    args.push("--meta", `${key}=${value}`);
  }
  return args;
}

/** True when a `docker manifest inspect` payload describes a multi-arch list. */
export function isMultiArchManifest(manifest: unknown): boolean {
  if (!manifest || typeof manifest !== "object") return false;
  const m = manifest as { mediaType?: string; manifests?: unknown };
  if (Array.isArray(m.manifests)) return true;
  return typeof m.mediaType === "string" && /manifest\.list|image\.index/.test(m.mediaType);
}

/**
 * Pick the contract wasm out of the files produced under the extracted source
 * tree. Toolchain intermediates live under `target/<triple>/release/deps|build`
 * and are ignored.
 */
export function pickBuiltWasm(relativePaths: string[]): string | null {
  const candidates = relativePaths.filter((p) => /(^|\/)target\/[^/]+\/release\/[^/]+\.wasm$/.test(p));
  return candidates.length === 1 ? candidates[0] : null;
}
