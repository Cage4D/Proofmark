import { describe, expect, it } from "vitest";
import { deriveLevel, deriveVerdict, guardDecision, levelLabel, levelReason, staleness } from "./verdict";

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

  it.each(["QUEUED", "RUNNING", "ERROR"] as const)("ignores a rebuild that is %s", (status) => {
    expect(deriveLevel([
      { method: "SEP55_ATTESTATION", status: "PASSED" },
      { method: "SEP58_REBUILD", status },
    ])).toBe("ATTESTED");
  });

  it("returns NONE when no proof exists", () => {
    expect(deriveLevel([
      { method: "META_PARSE", status: "PASSED" },
      { method: "SEP55_ATTESTATION", status: "NOT_APPLICABLE" },
      { method: "SEP58_REBUILD", status: "NOT_APPLICABLE" },
    ])).toBe("NONE");
  });
});

describe("a rebuild that matches, for a contract that names a repo", () => {
  const sourceRepo = "github:acme/vault";
  const rebuilt = (sourceUri: string) => [
    { method: "SEP55_ATTESTATION" as const, status: "FAILED" as const, details: { reason: "not_found" } },
    { method: "SEP58_REBUILD" as const, status: "PASSED" as const, details: { sourceUri } },
  ];

  it("is not verified when the archive comes from somewhere else", () => {
    const verdict = deriveVerdict(rebuilt("https://evil.example/source.tar.gz"), { sourceRepo });
    expect(verdict.level).toBe("NONE");
    expect(verdict.reason).toBe("This contract says it comes from github:acme/vault, but nothing from that repo backs it up.");
  });

  it("is verified when the archive is a release of that repo", () => {
    const verdict = deriveVerdict(rebuilt("https://github.com/acme/vault/releases/download/v1/source.tar.gz"), { sourceRepo });
    expect(verdict).toEqual({ level: "MATCHED", reason: "We rebuilt this from github:acme/vault and got identical code." });
  });

  it("is verified when GitHub signed a record for that repo, and only then names a commit", () => {
    const verdict = deriveVerdict(
      [
        { method: "SEP55_ATTESTATION", status: "PASSED", details: { gitCommit: "9f2c1ab1234" } },
        { method: "SEP58_REBUILD", status: "PASSED", details: { sourceUri: "https://elsewhere.example/source.tar.gz" } },
      ],
      { sourceRepo },
    );
    expect(verdict).toEqual({ level: "MATCHED", reason: "We rebuilt this from github:acme/vault at 9f2c1ab and got identical code." });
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

  it("counts in plain English", () => {
    expect(guardDecision([{ level: "NONE" }]).summary).toBe("1 contract in this transaction has no build proof.");
    expect(guardDecision([{ level: "NONE" }, { level: "NONE" }]).summary).toBe("2 contracts in this transaction have no build proof.");
  });

  it("warns when money goes to an unnamed address, even if all the code is verified", () => {
    const skim = { asset: "USDC", issuer: null, amount: "0.1", from: null, to: "G" };
    expect(guardDecision([{ level: "MATCHED" }], [skim])).toEqual({
      decision: "WARN",
      summary: "No unverified code here, but 0.1 USDC goes to an address this call doesn't name.",
    });
    expect(guardDecision([{ level: "NONE" }], [skim, skim]).summary).toBe(
      "1 contract in this transaction has no build proof, and 2 payments go to addresses this call doesn't name.",
    );
    expect(guardDecision([{ level: "MISMATCH" }], [skim]).decision).toBe("BLOCK");
  });

  it("never calls a transaction verified when it found no contract", () => {
    expect(guardDecision([]).decision).toBe("WARN");
  });

  it("says so when everything is built into Stellar", () => {
    expect(guardDecision([{ level: "BUILT_IN" }]).summary).toContain("built into Stellar");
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
