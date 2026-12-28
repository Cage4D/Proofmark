import { readFileSync } from "node:fs";
import type { Check } from "@proofmark/shared";
import { describe, expect, it } from "vitest";
import { evidenceUrl, GUARD_INSTALL } from "./links";
import { currentVerdict, proofNote } from "./proof";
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

describe("the note under a proof row", () => {
  const passed: Check = {
    id: "chk_1", method: "SEP58_REBUILD", status: "PASSED", summary: "Identical code.", details: {},
    startedAt: null, finishedAt: "2026-12-25T23:47:45.021Z",
  };

  it("dates the result when a newer check couldn't finish, and stays quiet otherwise", () => {
    expect(proofNote(passed)).toBeUndefined();
    expect(proofNote({ ...passed, unfinishedRetry: { at: "2026-12-28T15:49:20.000Z", summary: "Rate limited." } })).toBe(
      "This result is from 25 Dec 2026, 23:47 UTC. A newer check on 28 Dec 2026, 15:49 UTC couldn't finish.",
    );
    expect(proofNote({ ...passed, status: "ERROR", summary: "Rate limited." })).toBe("Rate limited.");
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

it("tells people to install the Guard by its real name", () => {
  const { name } = JSON.parse(readFileSync("../../packages/guard/package.json", "utf8")) as { name: string };
  expect(GUARD_INSTALL).toBe(`npm install ${name}`);
});
