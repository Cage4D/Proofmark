import { describe, expect, it } from "vitest";
import { parseContractMeta, parseMetaEntriesFromWasm } from "./meta";

function uleb128(n: number): number[] {
  const out: number[] = [];
  do {
    let byte = n & 0x7f;
    n >>>= 7;
    if (n !== 0) byte |= 0x80;
    out.push(byte);
  } while (n !== 0);
  return out;
}

function xdrString(s: string): Buffer {
  const b = Buffer.from(s, "utf8");
  const pad = (4 - (b.length % 4)) % 4;
  const out = Buffer.alloc(4 + b.length + pad);
  out.writeUInt32BE(b.length, 0);
  b.copy(out, 4);
  return out;
}

function scMetaEntryV0(key: string, value: string): Buffer {
  return Buffer.concat([Buffer.from([0, 0, 0, 0]), xdrString(key), xdrString(value)]); // kind 0
}

function wasmWithMeta(entries: Array<[string, string]>): Buffer {
  return wasmWithMetaSections([entries]);
}

function wasmWithMetaSections(sections: Array<Array<[string, string]>>): Buffer {
  const name = Buffer.from("contractmetav0", "utf8");
  const parts = sections.map((entries) => {
    const payload = Buffer.concat(entries.map(([k, v]) => scMetaEntryV0(k, v)));
    const sectionBody = Buffer.concat([Buffer.from(uleb128(name.length)), name, payload]);
    return Buffer.concat([Buffer.from([0]), Buffer.from(uleb128(sectionBody.length)), sectionBody]);
  });
  return Buffer.concat([Buffer.from([0x00, 0x61, 0x73, 0x6d, 1, 0, 0, 0]), ...parts]);
}

describe("parseMetaEntriesFromWasm", () => {
  it("reads contractmetav0 entries", () => {
    const wasm = wasmWithMeta([
      ["source_repo", "github:acme/orbit-vault"],
      ["home_domain", "proofmark.example"],
      ["bldimg", "docker.io/stellar/stellar-cli@sha256:abc"],
      ["source_sha256", "deadbeef"],
      ["git_commit", "9f2c1ab"],
    ]);
    const entries = parseMetaEntriesFromWasm(wasm);
    expect(entries).toContainEqual({ key: "source_repo", value: "github:acme/orbit-vault" });
    expect(entries).toHaveLength(5);
  });

  it("returns empty when no custom section", () => {
    const wasm = Buffer.from([0x00, 0x61, 0x73, 0x6d, 1, 0, 0, 0]);
    expect(parseMetaEntriesFromWasm(wasm)).toEqual([]);
  });

  it("reads every contractmetav0 section (compiler section then CLI --meta section)", () => {
    const wasm = wasmWithMetaSections([
      [
        ["rsver", "1.91.0"],
        ["rssdkver", "30.0.0"],
      ],
      [
        ["cliver", "30.1.0"],
        ["bldimg", "docker.io/stellar/stellar-cli:30.1.0@sha256:abc"],
        ["bldopt", "--locked"],
      ],
    ]);
    const entries = parseMetaEntriesFromWasm(wasm);
    expect(entries.map((e) => e.key)).toEqual(["rsver", "rssdkver", "cliver", "bldimg", "bldopt"]);
  });
});

describe("parseContractMeta", () => {
  it("extracts sep58 fields", () => {
    const parsed = parseContractMeta([
      { key: "source_repo", value: "github:acme/orbit-vault" },
      { key: "bldimg", value: "docker.io/stellar/stellar-cli@sha256:abc" },
      { key: "source_sha256", value: "abc123" },
      { key: "source_uri", value: "https://example.com/source.tar.gz" },
      { key: "bldopt", value: "--meta source_repo=github:acme/orbit-vault" },
      { key: "bldopt", value: "--release" },
    ]);
    expect(parsed.sourceRepo).toBe("github:acme/orbit-vault");
    expect(parsed.sep58?.bldimg).toContain("stellar-cli");
    expect(parsed.sep58?.source_sha256).toBe("abc123");
    expect(parsed.sep58?.bldopt).toEqual(["--meta source_repo=github:acme/orbit-vault", "--release"]);
  });

  it("returns null sep58 when required fields missing", () => {
    const parsed = parseContractMeta([{ key: "source_repo", value: "github:acme/orbit-vault" }]);
    expect(parsed.sep58).toBeNull();
  });
});
