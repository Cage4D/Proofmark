import { readFileSync } from "node:fs";
import type { Check } from "@proofmark/shared";
import { describe, expect, it } from "vitest";
import { evidenceUrl, GUARD_VERSION } from "./links";
import { currentVerdict } from "./proof";
import { parseQuery } from "./query";
import { looksLikeTransaction } from "./transactions";
import { VERDICTS, type VerdictState } from "./verdict";

describe("verdict labels", () => {
  it.each<[VerdictState, string]>([
    ["MATCHED", "Verified: rebuilt and matched"],
    ["ATTESTED", "Verified: built by GitHub"],
    ["BUILT_IN", "Built into Stellar"],
    ["NONE", "Not verified: no build proof"],
    ["MISMATCH", "Does not match its source"],
  ])("%s reads %s", (level, label) => expect(VERDICTS[level].full).toBe(label));

  it("says Checking only while unproven code is still being checked", () => {
    const running = [{ status: "RUNNING" } as Check];
    expect(currentVerdict("NONE", running)).toBe("CHECKING");
    expect(currentVerdict("NONE", [])).toBe("NONE");
    expect(currentVerdict("MISMATCH", running)).toBe("MISMATCH");
  });
});

describe("what people paste into the search box", () => {
  it("reads contract IDs, fingerprints and names, and refuses the rest", () => {
    expect(parseQuery(` ${"C".padEnd(56, "A")} `)).toBe("C".padEnd(56, "A"));
    expect(parseQuery("AB".repeat(32))).toBe("ab".repeat(32));
    expect(parseQuery("Orbit-Vault")).toBe("orbit-vault");
    expect(parseQuery("not a name!")).toBeNull();
  });

  it("recognises a transaction, and nothing shorter", () => {
    expect(looksLikeTransaction(`AAAAAgAAAAA${"B".repeat(200)}==`)).toBe(true);
    expect(looksLikeTransaction("AAAAAgAAAAA=")).toBe(false);
    expect(looksLikeTransaction("ab".repeat(32))).toBe(false);
  });
});

it("links a signed workflow to a page that exists", () => {
  expect(evidenceUrl("https://github.com/o/r/.github/workflows/build.yml@refs/heads/main")).toBe("https://github.com/o/r/blob/main/.github/workflows/build.yml");
  expect(evidenceUrl("https://github.com/o/r/.github/workflows/build.yml@refs/tags/v1.2")).toBe("https://github.com/o/r/blob/v1.2/.github/workflows/build.yml");
  expect(evidenceUrl("https://github.com/o/r/actions/runs/1")).toBe("https://github.com/o/r/actions/runs/1");
});

it("offers the version of the Guard package that is in the repo", () => {
  const { version } = JSON.parse(readFileSync("../../packages/guard/package.json", "utf8")) as { version: string };
  expect(GUARD_VERSION).toBe(version);
});
