import { createHash } from "crypto";
import { StrKey } from "@stellar/stellar-sdk";

export function sha256Hex(input: Buffer | string): string {
  return createHash("sha256").update(input).digest("hex");
}

export function isWasmHash(value: string): boolean {
  return /^[0-9a-f]{64}$/i.test(value.trim());
}

/** Checks the ID's checksum too, so a typo isn't mistaken for Stellar being down. */
export function isContractId(value: string): boolean {
  return StrKey.isValidContract(value.trim());
}

export function normalizeHash(value: string): string {
  return value.trim().toLowerCase();
}
