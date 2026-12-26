import type { CheckMethod, CheckStatus, Level, Network } from "@proofmark/shared";

export type EvidenceCheck = { id: string; method: CheckMethod; status: CheckStatus };

/**
 * The exact text whose SHA-256 is recorded on-chain with a verdict. The API publishes it, so anyone
 * can hash it and compare. Changing the fields or their order breaks that for records already made.
 */
export function evidenceDocument(verdict: {
  network: Network;
  wasmHash: string;
  level: Level;
  checks: EvidenceCheck[];
}): string {
  return JSON.stringify({
    network: verdict.network,
    wasmHash: verdict.wasmHash,
    level: verdict.level,
    checks: verdict.checks.map(({ id, method, status }) => ({ id, method, status })),
  });
}
