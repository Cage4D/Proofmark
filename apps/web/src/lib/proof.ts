import type { Check } from "@proofmark/shared";
import { utc } from "./format";
import type { VerdictState, VerdictTone } from "./verdict";

type Status = Check["status"];
export type ProofMethod = "SEP58_REBUILD" | "SEP55_ATTESTATION";
type Outcome = { tone: VerdictTone; text: string };

const neutral = (text: string): Outcome => ({ tone: "builtin", text });

/** Amber stays reserved for the verdict itself, so "no info" rows are neutral. */
export const PROOFS: Record<ProofMethod, { title: string; outcome: Record<Status, Outcome> }> = {
  SEP58_REBUILD: {
    title: "Rebuilt from source",
    outcome: {
      QUEUED: { tone: "checking", text: "Rebuilding…" },
      RUNNING: { tone: "checking", text: "Rebuilding…" },
      PASSED: { tone: "verified", text: "Matched" },
      FAILED: { tone: "mismatch", text: "Didn't match" },
      NOT_APPLICABLE: neutral("No rebuild info"),
      ERROR: neutral("Couldn't finish"),
    },
  },
  SEP55_ATTESTATION: {
    title: "Built by GitHub",
    outcome: {
      QUEUED: { tone: "checking", text: "Checking…" },
      RUNNING: { tone: "checking", text: "Checking…" },
      PASSED: { tone: "verified", text: "Signed record found" },
      FAILED: { tone: "mismatch", text: "Record doesn't match" },
      NOT_APPLICABLE: neutral("No record"),
      ERROR: neutral("Couldn't finish"),
    },
  },
};

export const isRunning = (check: Check) => check.status === "QUEUED" || check.status === "RUNNING";

/** True when the newest try didn't get an answer, even if an earlier one did. */
export const couldNotFinish = (check: Check) => check.status === "ERROR" || check.unfinishedRetry !== undefined;

/** The line under a proof row, when its result alone doesn't tell the whole story. */
export function proofNote(check: Check): string | undefined {
  if (check.method === "SEP58_REBUILD" && isRunning(check)) {
    return "Rebuilding from source. This usually takes 3 to 6 minutes. You can leave this page.";
  }
  if (check.unfinishedRetry) {
    const result = check.finishedAt ? `This result is from ${utc(check.finishedAt)}.` : "This is an earlier result.";
    return `${result} A newer check on ${utc(check.unfinishedRetry.at)} couldn't finish.`;
  }
  return check.status === "ERROR" ? check.summary : undefined;
}

export const findProof = (checks: Check[], method: ProofMethod) => checks.find((c) => c.method === method);

/** While checks run on code nobody has proven yet, show "Checking…", never a verdict we don't have. */
export function currentVerdict(level: VerdictState, checks: Check[]): VerdictState {
  return level === "NONE" && checks.some(isRunning) ? "CHECKING" : level;
}

/** What "Show proof details" lists. Only evidence we have a plain name for is shown. */
const EVIDENCE: [label: string, keys: string[]][] = [
  ["Build image", ["image", "buildImage", "bldimg"]],
  ["Code we rebuilt", ["rebuiltHash"]],
  ["Code on Stellar", ["originalHash", "wasmHash"]],
  ["Source archive", ["sourceUri", "source_uri"]],
  ["Source archive fingerprint", ["sourceSha256", "source_sha256"]],
  ["Signed by", ["signerIdentity", "signerWorkflow", "attestor"]],
  ["Build run", ["runUrl", "workflowUrl"]],
];

export function proofDetails(...sources: (Record<string, unknown> | null | undefined)[]): { label: string; value: string }[] {
  const all = Object.assign({}, ...sources.filter(Boolean).reverse()) as Record<string, unknown>;
  return EVIDENCE.flatMap(([label, keys]) => {
    const value = keys.map((k) => all[k]).find((v) => typeof v === "string" && v);
    return value ? [{ label, value: value as string }] : [];
  });
}
