/** Posts a rebuild result to the API's `/v1/internal/rebuild-callback`, signed with the shared secret. */
import { createHmac } from "node:crypto";

export type RebuildStatus = "PASSED" | "FAILED" | "ERROR";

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
