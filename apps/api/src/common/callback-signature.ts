import { createHmac } from "node:crypto";
import { ApiError } from "./api-error";
import { safeStringEqual } from "./error-utils";

/** Checks the signature against the exact bytes we received, so how either side formats JSON doesn't matter. */
export function assertCallbackSignature(body: Buffer | undefined, signature: string | undefined, secret: string): void {
  const expected = createHmac("sha256", secret).update(body ?? "").digest("hex");
  if (!signature || !safeStringEqual(signature, expected)) {
    throw new ApiError(401, "UNAUTHORIZED", "Invalid callback signature.");
  }
}
