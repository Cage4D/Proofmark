import { describe, expect, it } from "vitest";
import { readResultJson } from "./rebuild-artifact";
import { buildStoredZip, buildStreamedZip } from "./zip.fixture";

const RESULT = JSON.stringify({ status: "PASSED", checkId: "chk_1" });

describe("readResultJson", () => {
  it("reads the kind of zip GitHub's uploader makes", () => {
    expect(readResultJson(buildStreamedZip("result.json", RESULT))).toBe(RESULT);
  });

  it("reads a zip that only has local headers", () => {
    expect(readResultJson(buildStoredZip("result.json", RESULT))).toBe(RESULT);
  });

  it("returns null for another file, a cut-off zip and something that isn't a zip", () => {
    const zip = buildStreamedZip("result.json", RESULT);
    expect(readResultJson(buildStreamedZip("other.json", RESULT))).toBeNull();
    expect(readResultJson(zip.subarray(0, 40))).toBeNull();
    expect(readResultJson(Buffer.from("not a zip"))).toBeNull();
    expect(readResultJson(Buffer.alloc(0))).toBeNull();
  });
});
