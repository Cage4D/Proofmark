import { ApiError, GuardInspectResponse, type GuardResult } from "@proofmark/shared";

export type { GuardResult } from "@proofmark/shared";

export type InspectTransactionOptions = {
  network: string;
  apiBase: string;
  sourceAccount?: string;
  demoLabel?: "real" | "copycat";
};

function extractErrorMessage(payload: unknown, status: number): string {
  const parsed = ApiError.safeParse(payload);
  if (parsed.success) return parsed.data.error.message;
  if (payload && typeof payload === "object" && "error" in payload) {
    const err = (payload as { error?: { message?: unknown } }).error;
    if (typeof err?.message === "string" && err.message.length > 0) return err.message;
  }
  return `Inspect failed (${status})`;
}

export async function inspectTransaction(
  xdr: string,
  opts: InspectTransactionOptions,
): Promise<GuardResult> {
  const response = await fetch(`${opts.apiBase}/v1/guard/inspect`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      unsignedTxXdr: xdr,
      network: opts.network,
      sourceAccount: opts.sourceAccount,
      demoLabel: opts.demoLabel,
    }),
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(extractErrorMessage(payload, response.status));
  }
  const parsed = GuardInspectResponse.safeParse(payload);
  if (!parsed.success) {
    console.error("Guard parse error", parsed.error.flatten());
    throw new Error("Unexpected response from server.");
  }
  return parsed.data.data;
}

export function shouldBlock(result: GuardResult): boolean {
  return result.decision === "BLOCK";
}
