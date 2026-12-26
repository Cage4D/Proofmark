import type { CheckMethod, CheckStatus, Decision, GuardContract, Level, TokenMove } from "@proofmark/shared";
import { isPublishedByRepo } from "./source-binding";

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

type ReasonContext = {
  sourceRepo?: string | null;
  /** Only pass a commit that GitHub's signed record names. A contract's own metadata can claim any commit. */
  gitCommit?: string | null;
  /** The rebuild matched, but nothing ties the archive to `sourceRepo`. */
  unlinkedRebuild?: boolean;
};

export function levelReason(level: Level, ctx: ReasonContext = {}): string {
  const repo = ctx.sourceRepo ?? "the published source";
  const at = ctx.gitCommit ? ` at ${ctx.gitCommit.slice(0, 7)}` : "";
  switch (level) {
    case "MATCHED":
      return `We rebuilt this from ${repo}${at} and got identical code.`;
    case "ATTESTED":
      return `GitHub signed a record that a workflow in ${repo}${at} produced this exact code.`;
    case "BUILT_IN":
      return "This is Stellar's built-in token contract. It has no custom code.";
    case "MISMATCH":
      return "The published source builds different code from what is on-chain.";
    case "NONE":
      return ctx.unlinkedRebuild && ctx.sourceRepo
        ? `This contract says it comes from ${ctx.sourceRepo}, but nothing from that repo backs it up.`
        : "No build proof found for this code.";
    default: { const _x: never = level; return _x; }
  }
}

type DeriveOptions = {
  isBuiltIn?: boolean;
  /** The repo the contract names in its own metadata. A claim until something from that repo backs it up. */
  sourceRepo?: string | null;
  sourceUri?: string | null;
};

/** The verdict and its sentence, from the checks that reached an answer (see `isSettled`). */
export function deriveVerdict(checks: CheckLike[], opts: DeriveOptions = {}): { level: Level; reason: string } {
  if (opts.isBuiltIn) return { level: "BUILT_IN", reason: levelReason("BUILT_IN") };

  const rebuild = checks.find((c) => c.method === "SEP58_REBUILD" && isSettled(c.status));
  const attestation = checks.find((c) => c.method === "SEP55_ATTESTATION" && isSettled(c.status));

  if (
    (rebuild?.status === "FAILED" && isHashMismatch(rebuild.details)) ||
    (attestation?.status === "FAILED" && attestation.details?.reason === "digest_mismatch")
  ) {
    return { level: "MISMATCH", reason: levelReason("MISMATCH") };
  }

  const attested = attestation?.status === "PASSED";
  const signedCommit = attestation?.details?.gitCommit;
  const ctx = { sourceRepo: opts.sourceRepo, gitCommit: attested && typeof signedCommit === "string" ? signedCommit : null };

  if (rebuild?.status === "PASSED") {
    const downloadedFrom = typeof rebuild.details?.sourceUri === "string" ? rebuild.details.sourceUri : opts.sourceUri;
    if (attested || isPublishedByRepo(downloadedFrom, opts.sourceRepo)) {
      return { level: "MATCHED", reason: levelReason("MATCHED", ctx) };
    }
    return { level: "NONE", reason: levelReason("NONE", { ...ctx, unlinkedRebuild: true }) };
  }
  if (attested) return { level: "ATTESTED", reason: levelReason("ATTESTED", ctx) };
  return { level: "NONE", reason: levelReason("NONE") };
}

export function deriveLevel(checks: CheckLike[], opts: DeriveOptions = {}): Level {
  return deriveVerdict(checks, opts).level;
}

export const UNSETTLED_STATUSES = ["QUEUED", "RUNNING", "ERROR"] as const satisfies readonly CheckStatus[];

/**
 * A code fingerprint never changes, so an answer about it stays true. A check that is waiting,
 * running or couldn't finish has no answer yet and must not replace an earlier one.
 */
export function isSettled(status: CheckStatus): boolean {
  return !(UNSETTLED_STATUSES as readonly CheckStatus[]).includes(status);
}

function isHashMismatch(details?: Record<string, unknown> | null): boolean {
  if (!details) return false;
  if (details.reason === "hash_mismatch") return true;
  const original = details.originalHash ?? details.wasmHash;
  const rebuilt = details.rebuiltHash;
  return typeof original === "string" && typeof rebuilt === "string" && original !== rebuilt;
}

function describeUnexpected(moves: TokenMove[]): string {
  return moves.length === 1
    ? `${moves[0].amount} ${moves[0].asset} goes to an address this call doesn't name`
    : `${moves.length} payments go to addresses this call doesn't name`;
}

export function guardDecision(
  contracts: Pick<GuardContract, "level">[],
  unexpected: TokenMove[] = [],
): { decision: Decision; summary: string } {
  if (contracts.some((c) => c.level === "MISMATCH")) {
    return { decision: "BLOCK", summary: "A contract in this transaction does not match its published source." };
  }
  if (contracts.length === 0) {
    return { decision: "WARN", summary: "We couldn't find a contract in this transaction, so nothing was verified." };
  }
  const unproven = contracts.filter((c) => c.level === "NONE").length;
  if (unproven > 0) {
    const subject = unproven === 1 ? "1 contract in this transaction has" : `${unproven} contracts in this transaction have`;
    const alsoPays = unexpected.length > 0 ? `, and ${describeUnexpected(unexpected)}` : "";
    return { decision: "WARN", summary: `${subject} no build proof${alsoPays}.` };
  }
  if (unexpected.length > 0) {
    return { decision: "WARN", summary: `No unverified code here, but ${describeUnexpected(unexpected)}.` };
  }
  if (contracts.every((c) => c.level === "BUILT_IN")) {
    return { decision: "OK", summary: "This transaction only touches contracts built into Stellar. They have no custom code." };
  }
  return { decision: "OK", summary: "Every contract this transaction touches is verified." };
}

export const STALENESS_WINDOW_MS = 24 * 60 * 60 * 1000;

export function staleness(checkedAt: Date, now = new Date()): "fresh" | "stale" {
  const ageMs = now.getTime() - checkedAt.getTime();
  return ageMs <= STALENESS_WINDOW_MS ? "fresh" : "stale";
}
