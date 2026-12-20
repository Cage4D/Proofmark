import { createHash } from "crypto";

export function sha256Hex(input: Buffer | string): string {
  return createHash("sha256").update(input).digest("hex");
}

export function isWasmHash(value: string): boolean {
  return /^[0-9a-f]{64}$/i.test(value.trim());
}

export function isContractId(value: string): boolean {
  return /^C[A-Z2-7]{55}$/.test(value.trim());
}

export function normalizeHash(value: string): string {
  return value.trim().toLowerCase();
}
