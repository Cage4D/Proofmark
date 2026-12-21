import type { CheckMethod, CheckStatus, Decision, GuardContract, Level } from "@proofmark/shared";

export type CheckLike = {
  method: CheckMethod;
  status: CheckStatus;
  details?: Record<string, unknown> | null;
};

export function levelLabel(level: Level): string {
  switch (level) {
    case "MATCHED": return "Verified: rebuilt and matched";
    case "ATTESTED": return "Verified: built by GitHub";
    case "BUILT_IN": return "Built into Stellar";
    case "MISMATCH": return "Does not match its source";
    case "NONE": return "Not verified";
    default: { const _x: never = level; return _x; }
  }
}

export function levelReason(level: Level, ctx: { sourceRepo?: string | null; gitCommit?: string | null } = {}): string {
  const repo = ctx.sourceRepo ?? "the published source";
  const commit = ctx.gitCommit ? ctx.gitCommit.slice(0, 7) : "the published commit";
  switch (level) {
    case "MATCHED":
      return `We rebuilt this from ${repo} at ${commit} and got identical code.`;
    case "ATTESTED":
      return `GitHub signed a record that this exact code was built from ${repo} at ${commit}.`;
    case "BUILT_IN":
      return "This is Stellar's built-in token contract. It has no custom code.";
    case "MISMATCH":
      return "The published source builds different code from what is on-chain.";
    case "NONE":
      return "No build proof found for this code.";
    default: { const _x: never = level; return _x; }
  }
}

export function deriveLevel(checks: CheckLike[], opts: { isBuiltIn?: boolean; previousLevel?: Level } = {}): Level {
  if (opts.isBuiltIn) return "BUILT_IN";

  const byMethod = (m: CheckMethod) => checks.filter((c) => c.method === m);
  const rebuild = byMethod("SEP58_REBUILD");
  const attest = byMethod("SEP55_ATTESTATION");

  const rebuildMismatch = rebuild.some((c) => c.status === "FAILED" && isHashMismatch(c.details));
  const attestMismatch = attest.some((c) => c.status === "FAILED" && c.details?.reason === "digest_mismatch");
  if (rebuildMismatch || attestMismatch) return "MISMATCH";

  const rebuildPassed = rebuild.some((c) => c.status === "PASSED");
  if (rebuildPassed) return "MATCHED";

  const attestPassed = attest.some((c) => c.status === "PASSED");
  if (attestPassed) return "ATTESTED";

  // Rebuild ERROR (infra) never downgrades; leave previous level if we had one.
  const rebuildErrored = rebuild.some((c) => c.status === "ERROR");
  if (rebuildErrored && opts.previousLevel && opts.previousLevel !== "NONE") return opts.previousLevel;

  return "NONE";
}

function isHashMismatch(details?: Record<string, unknown> | null): boolean {
  if (!details) return false;
  if (details.reason === "hash_mismatch") return true;
  const original = details.originalHash ?? details.wasmHash;
  const rebuilt = details.rebuiltHash;
  return typeof original === "string" && typeof rebuilt === "string" && original !== rebuilt;
}

export function guardDecision(contracts: Pick<GuardContract, "level">[]): { decision: Decision; summary: string } {
  if (contracts.some((c) => c.level === "MISMATCH")) {
    return { decision: "BLOCK", summary: "A contract in this transaction does not match its published source." };
  }
  const noneCount = contracts.filter((c) => c.level === "NONE").length;
  if (noneCount > 0) {
    return { decision: "WARN", summary: `${noneCount} contract(s) in this transaction have no build proof.` };
  }
  return { decision: "OK", summary: "Every contract this transaction touches is verified." };
}

export const STALENESS_WINDOW_MS = 24 * 60 * 60 * 1000;

export function staleness(checkedAt: Date, now = new Date()): "fresh" | "stale" {
  const ageMs = now.getTime() - checkedAt.getTime();
  return ageMs <= STALENESS_WINDOW_MS ? "fresh" : "stale";
}
