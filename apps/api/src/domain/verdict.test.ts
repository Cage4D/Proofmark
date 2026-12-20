import { describe, expect, it } from "vitest";
import { deriveLevel, guardDecision, levelLabel, levelReason, staleness } from "./verdict";

describe("deriveLevel", () => {
  it("returns BUILT_IN for stellar asset contracts", () => {
    expect(deriveLevel([], { isBuiltIn: true })).toBe("BUILT_IN");
  });

  it("returns MATCHED when rebuild passes", () => {
    expect(deriveLevel([
      { method: "SEP55_ATTESTATION", status: "PASSED" },
      { method: "SEP58_REBUILD", status: "PASSED" },
    ])).toBe("MATCHED");
  });

  it("returns ATTESTED when only attestation passes", () => {
    expect(deriveLevel([
      { method: "SEP55_ATTESTATION", status: "PASSED" },
      { method: "SEP58_REBUILD", status: "NOT_APPLICABLE" },
    ])).toBe("ATTESTED");
  });

  it("returns MISMATCH on rebuild hash mismatch", () => {
    expect(deriveLevel([
      { method: "SEP58_REBUILD", status: "FAILED", details: { reason: "hash_mismatch", originalHash: "a", rebuiltHash: "b" } },
    ])).toBe("MISMATCH");
  });

  it("returns MISMATCH on attestation digest mismatch (beats others)", () => {
    expect(deriveLevel([
      { method: "SEP55_ATTESTATION", status: "FAILED", details: { reason: "digest_mismatch" } },
      { method: "SEP58_REBUILD", status: "PASSED" },
    ])).toBe("MISMATCH");
  });

  it("keeps previous level on rebuild infra error", () => {
    expect(deriveLevel([{ method: "SEP58_REBUILD", status: "ERROR" }], { previousLevel: "ATTESTED" })).toBe("ATTESTED");
  });

  it("returns NONE when no proof exists", () => {
    expect(deriveLevel([
      { method: "META_PARSE", status: "PASSED" },
      { method: "SEP55_ATTESTATION", status: "NOT_APPLICABLE" },
      { method: "SEP58_REBUILD", status: "NOT_APPLICABLE" },
    ])).toBe("NONE");
  });
});

describe("guardDecision", () => {
  it("blocks on mismatch", () => {
    expect(guardDecision([{ level: "MATCHED" }, { level: "MISMATCH" }])).toEqual({
      decision: "BLOCK",
      summary: "A contract in this transaction does not match its published source.",
    });
  });

  it("warns on unverified", () => {
    expect(guardDecision([{ level: "MATCHED" }, { level: "NONE" }]).decision).toBe("WARN");
  });

  it("ok when all verified/built-in", () => {
    expect(guardDecision([{ level: "MATCHED" }, { level: "BUILT_IN" }])).toEqual({
      decision: "OK",
      summary: "Every contract this transaction touches is verified.",
    });
  });
});

describe("labels/reason/staleness", () => {
  it("formats match reason with repo and commit", () => {
    expect(levelReason("MATCHED", { sourceRepo: "github:acme/vault", gitCommit: "9f2c1ab1234" }))
      .toContain("github:acme/vault at 9f2c1ab");
  });

  it("marks stale after 24h", () => {
    const old = new Date("2026-01-01T00:00:00Z");
    expect(staleness(old, new Date("2026-01-02T00:00:01Z"))).toBe("stale");
    expect(staleness(old, new Date("2026-01-01T23:59:59Z"))).toBe("fresh");
  });

  it("has labels for all levels", () => {
    for (const level of ["MATCHED","ATTESTED","BUILT_IN","NONE","MISMATCH"] as const) {
      expect(levelLabel(level).length).toBeGreaterThan(0);
    }
  });
});
