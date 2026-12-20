export type MetaEntry = { key: string; value: string };

export type ParsedMeta = {
  entries: MetaEntry[];
  sourceRepo: string | null;
  homeDomain: string | null;
  gitCommit: string | null;
  sep58: { bldimg: string; bldopt: string[]; bldarg: string[]; source_sha256: string; source_uri: string | null } | null;
};

export function parseContractMeta(entries: MetaEntry[]): ParsedMeta {
  const last = new Map(entries.map((e) => [e.key, e.value]));
  const sourceRepo = last.get("source_repo") ?? null;
  const homeDomain = last.get("home_domain") ?? null;
  const gitCommit = last.get("git_commit") ?? last.get("commit") ?? null;

  const bldimg = last.get("bldimg");
  const sourceSha = last.get("source_sha256");
  const sep58 = bldimg && sourceSha
    ? {
        bldimg,
        bldopt: entries.filter((e) => e.key === "bldopt").map((e) => e.value),
        bldarg: entries.filter((e) => e.key === "bldarg").map((e) => e.value),
        source_sha256: sourceSha,
        source_uri: last.get("source_uri") ?? null,
      }
    : null;

  return { entries, sourceRepo, homeDomain, gitCommit, sep58 };
}

export function parseMetaEntriesFromWasm(wasm: Buffer): MetaEntry[] {
  // A wasm may carry more than one `contractmetav0` custom section: the
  // compiler emits rsver/rssdkver, and `stellar contract build --meta` appends
  // its own section with cliver plus every recorded build field. Read them all
  // in file order.
  const out: MetaEntry[] = [];
  for (const payload of readCustomSections(wasm, "contractmetav0")) {
    out.push(...decodeScMetaEntries(payload));
  }
  return out;
}

function readCustomSections(wasm: Buffer, name: string): Buffer[] {
  const found: Buffer[] = [];
  if (wasm.length < 8) return found;
  // wasm magic + version
  if (wasm[0] !== 0x00 || wasm[1] !== 0x61 || wasm[2] !== 0x73 || wasm[3] !== 0x6d) return found;
  let offset = 8;
  while (offset < wasm.length) {
    const sectionId = wasm[offset++];
    const { value: size, next } = readUleb128(wasm, offset);
    offset = next;
    const end = offset + size;
    if (end > wasm.length) break;
    if (sectionId === 0) {
      const nameLen = readUleb128(wasm, offset);
      const sectionName = wasm.subarray(nameLen.next, nameLen.next + nameLen.value).toString("utf8");
      if (sectionName === name) found.push(Buffer.from(wasm.subarray(nameLen.next + nameLen.value, end)));
    }
    offset = end;
  }
  return found;
}

function decodeScMetaEntries(buf: Buffer): MetaEntry[] {
  // contractmetav0 is a sequence of XDR-encoded ScMetaEntry values.
  // ScMetaEntry is a union: switch (ScMetaKind) { case SC_META_V0: ScMetaV0 { string key; string val; } }
  // We decode minimally to avoid hard dependency on stellar-sdk XDR internals in tests.
  const out: MetaEntry[] = [];
  let offset = 0;
  while (offset + 4 <= buf.length) {
    const kind = buf.readInt32BE(offset); // XDR enums are i32
    offset += 4;
    if (kind !== 0) break; // only SC_META_V0 known
    const key = readXdrString(buf, offset); offset = key.next;
    const val = readXdrString(buf, offset); offset = val.next;
    out.push({ key: key.value, value: val.value });
  }
  return out;
}

function readXdrString(buf: Buffer, offset: number): { value: string; next: number } {
  const len = buf.readUInt32BE(offset);
  const start = offset + 4;
  const value = buf.subarray(start, start + len).toString("utf8");
  // XDR strings padded to 4 bytes
  const padded = start + len + ((4 - (len % 4)) % 4);
  return { value, next: padded };
}

function readUleb128(buf: Buffer, offset: number): { value: number; next: number } {
  let result = 0;
  let shift = 0;
  let pos = offset;
  while (pos < buf.length) {
    const byte = buf[pos++];
    result |= (byte & 0x7f) << shift;
    if ((byte & 0x80) === 0) break;
    shift += 7;
  }
  return { value: result, next: pos };
}
