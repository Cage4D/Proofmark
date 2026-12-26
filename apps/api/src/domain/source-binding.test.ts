import { describe, expect, it } from "vitest";
import { isPublishedByRepo } from "./source-binding";

const REPO = "github:acme/vault";

describe("isPublishedByRepo", () => {
  it.each([
    "https://github.com/acme/vault/releases/download/v1/source.tar.gz",
    "https://github.com/ACME/Vault/releases/download/v1/source.tar.gz",
    "https://github.com/acme/vault/archive/refs/tags/v1.0.0.tar.gz",
  ])("accepts %s", (uri) => expect(isPublishedByRepo(uri, REPO)).toBe(true));

  it.each([
    ["another repo", "https://github.com/evil/vault/releases/download/v1/source.tar.gz"],
    ["a repo whose name only starts the same", "https://github.com/acme/vault-evil/releases/download/v1/source.tar.gz"],
    ["another host", "https://evil.example/acme/vault/releases/download/v1/source.tar.gz"],
    ["a lookalike host", "https://github.com.evil.example/acme/vault/releases/download/v1/source.tar.gz"],
    ["credentials that look like the host", "https://github.com@evil.example/acme/vault/releases/download/v1/s.tar.gz"],
    ["a path that climbs out", "https://github.com/acme/vault/releases/download/../../../../evil/x/releases/download/v1/s.tar.gz"],
    ["an encoded path separator", "https://github.com/acme/vault/releases/download/v1%2f..%2f..%2fevil/s.tar.gz"],
    ["a commit archive, which can come from a fork", "https://github.com/acme/vault/archive/0123456789abcdef0123456789abcdef01234567.tar.gz"],
    ["a pull request archive", "https://github.com/acme/vault/archive/refs/pull/1/head.tar.gz"],
    ["plain http", "http://github.com/acme/vault/releases/download/v1/source.tar.gz"],
    ["nothing", null],
    ["not a URL", "source.tar.gz"],
  ])("rejects %s", (_name, uri) => expect(isPublishedByRepo(uri, REPO)).toBe(false));

  it("rejects a missing or non-GitHub repo", () => {
    const uri = "https://github.com/acme/vault/releases/download/v1/source.tar.gz";
    expect(isPublishedByRepo(uri, null)).toBe(false);
    expect(isPublishedByRepo(uri, "gitlab:acme/vault")).toBe(false);
  });
});
