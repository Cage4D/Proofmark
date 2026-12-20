import type { Level } from "@proofmark/shared";

/** A stored verdict, or a check that is still running. */
export type VerdictState = Level | "CHECKING";

export type VerdictTone = "verified" | "builtin" | "unverified" | "mismatch" | "checking";

type VerdictCopy = { tone: VerdictTone; full: string; short: string; badge: string };

/** Mirrors the mapping table in docs/design-system/components/VerdictPill/README.md. */
export const VERDICTS: Record<VerdictState, VerdictCopy> = {
  MATCHED: { tone: "verified", full: "Verified: rebuilt and matched", short: "Verified", badge: "rebuilt and matched" },
  ATTESTED: { tone: "verified", full: "Verified: built by GitHub", short: "Verified", badge: "built by GitHub" },
  BUILT_IN: { tone: "builtin", full: "Built into Stellar", short: "Built into Stellar", badge: "built into Stellar" },
  NONE: { tone: "unverified", full: "Not verified: no build proof", short: "Not verified", badge: "not verified" },
  MISMATCH: { tone: "mismatch", full: "Does not match its source", short: "Does not match its source", badge: "does not match" },
  CHECKING: { tone: "checking", full: "Checking…", short: "Checking…", badge: "checking" },
};

export function isVerified(state: VerdictState): boolean {
  return VERDICTS[state].tone === "verified";
}
