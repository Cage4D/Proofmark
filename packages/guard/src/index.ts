import { GuardInspectResponse, type GuardResult } from "@proofmark/shared";

export type { GuardResult } from "@proofmark/shared";

export async function inspectTransaction(
  xdr: string,
  opts: { network: string; apiBase: string; sourceAccount?: string; demoLabel?: "real" | "copycat" },
): Promise<GuardResult> {
  const res = await fetch(`${opts.apiBase}/v1/guard/inspect`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      unsignedTxXdr: xdr,
      network: opts.network,
      sourceAccount: opts.sourceAccount,
      demoLabel: opts.demoLabel,
    }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = json?.error?.message ?? `Inspect failed (${res.status})`;
    throw new Error(msg);
  }
  const parsed = GuardInspectResponse.safeParse(json);
  if (!parsed.success) {
    console.error("Guard parse error", parsed.error.flatten());
    throw new Error("Unexpected response from server.");
  }
  return parsed.data.data;
}

export function shouldBlock(result: GuardResult): boolean {
  return result.decision === "BLOCK";
}
