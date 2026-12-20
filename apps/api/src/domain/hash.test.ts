import { describe, expect, it } from "vitest";
import { isContractId, isWasmHash, normalizeHash, sha256Hex } from "./hash";

describe("hash utils", () => {
  it("detects contract ids and wasm hashes", () => {
    expect(isContractId("CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC")).toBe(true);
    expect(isContractId("not-a-contract")).toBe(false);
    expect(isWasmHash("a".repeat(64))).toBe(true);
    expect(isWasmHash("ABCDEF".repeat(10) + "abcd")).toBe(true);
    expect(isWasmHash("abc")).toBe(false);
  });

  it("normalizes hashes", () => {
    expect(normalizeHash("  ABCD  ")).toBe("abcd");
  });

  it("hashes deterministically", () => {
    expect(sha256Hex("proofmark")).toBe(sha256Hex("proofmark"));
    expect(sha256Hex("proofmark")).not.toBe(sha256Hex("other"));
  });
});
