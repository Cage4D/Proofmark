#!/usr/bin/env node
/**
 * Checks this repo's headline claims against Stellar testnet.
 * No install, no keys, no Docker, and it never calls the Proofmark API.
 *
 * Run: node scripts/check-chain.mjs
 *
 * For each contract it reads, straight from a public Stellar RPC server:
 *   1. which code the contract runs,
 *   2. that code, which it hashes again here,
 *   3. the verdict our verifier recorded for that code.
 * It doesn't rebuild the source. `pnpm rebuild:verify` does that, with Docker.
 */
export const RPC_URL = "https://soroban-testnet.stellar.org";
export const VERDICTS = "CAYS2GXLFGALX4QOHX42EPY72SITEAKXHDMHBMSS6CZLZH7OZVOAI67O";
export const VERIFIER = "GDJHDCVK5GLQUZ4YCCIDDMF3B4UH5NQIB4SBLKXZAAZP7BPJZJVQ5BJA";
export const LEVELS = ["No proof", "Built by GitHub", "Rebuilt and matched", "Does not match its source"];
export const CASES = [
  { name: "orbit-vault", id: "CD7MGLW4L7BP3QYEKMLDDMC7YDC5R2K5QLB5W57EP2M6JLCSO7X6NJYN", hash: "e866b14224b24cfe0e39aaee0c8663d01160eeec4d12143057e6d77763e384f6", level: 2 },
  { name: "proofmark-verdicts", id: VERDICTS, hash: "f6a3e3644d902ba7701c9fb778d94e8492ead3286d241bb42c6ed8910b10b8b7", level: 2 },
  { name: "mismatch fixture", id: "CAQR7PTJL4346MHFLGIIEQEVRTNXV3TNXTPDHJCSL5T6TIGFORDG7KOX", hash: "0deb336907d3b78aec47389a4f90af6b5dd15b196b703e678cfac0dd32a6efac", level: 3 },
];

const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
const unhex = (s) => s.match(/../g).map((h) => parseInt(h, 16));
const u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const ascii = (s) => [...s].map((c) => c.charCodeAt(0));
const toBase64 = (bytes) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const readU32 = (bytes, at) => new DataView(bytes.buffer, bytes.byteOffset).getUint32(at);

/** The 32 raw bytes inside a G... or C... address. */
function decodeAddress(address) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const char of address) bits += alphabet.indexOf(char).toString(2).padStart(5, "0");
  const bytes = bits.match(/.{8}/g).map((b) => parseInt(b, 2));
  return bytes.slice(1, 33);
}

// The few XDR shapes a ledger key needs. Numbers are the type tags from Stellar's XDR.
const padded = (bytes) => [...bytes, ...Array((4 - (bytes.length % 4)) % 4).fill(0)];
const symbol = (s) => [...u32(15), ...u32(s.length), ...padded(ascii(s))];
const bytesValue = (b) => [...u32(13), ...u32(b.length), ...padded(b)];
const accountValue = (g) => [...u32(18), ...u32(0), ...u32(0), ...decodeAddress(g)];
const vector = (items) => [...u32(16), ...u32(1), ...u32(items.length), ...items.flat()];
const contractData = (contract, key) => [...u32(6), ...u32(1), ...decodeAddress(contract), ...key, ...u32(1)];

export const instanceKey = (contract) => toBase64(contractData(contract, u32(20)));
export const codeKey = (hash) => toBase64([...u32(7), ...unhex(hash)]);
export const verdictKey = (hash) =>
  toBase64(contractData(VERDICTS, vector([symbol("Verdict"), bytesValue(unhex(hash)), accountValue(VERIFIER)])));

async function readLedger(keys) {
  const res = await fetch(RPC_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getLedgerEntries", params: { keys } }),
  });
  if (!res.ok) throw new Error(`Stellar RPC answered ${res.status}`);
  const { result, error } = await res.json();
  if (error) throw new Error(error.message);
  return result;
}

/** Position just after `needle`, or -1. */
function after(haystack, needle) {
  outer: for (let i = 0; i <= haystack.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) if (haystack[i + j] !== needle[j]) continue outer;
    return i + needle.length;
  }
  return -1;
}

/** An instance entry ends in ContractExecutable::Wasm(hash) plus storage: find the "instance, wasm" tags. */
function runningHash(entry) {
  const at = after(entry, [...u32(19), ...u32(0)]);
  return at < 0 ? null : hex(entry.slice(at, at + 32));
}

/** A code entry ends in the Wasm itself: a length, then the bytes, which start with \0asm. */
async function hashOfCode(entry) {
  const magic = after(entry, [0, 0x61, 0x73, 0x6d]);
  if (magic < 0) return null;
  const start = magic - 4;
  const code = entry.slice(start, start + readU32(entry, start - 4));
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", code)));
}

/** level is stored as the map entry "level" -> u32. */
function recordedLevel(entry) {
  const at = after(entry, [...symbol("level"), ...u32(3)]);
  return at < 0 ? null : readU32(entry, at);
}

/** The verdict recorded on-chain for this code, or null. */
export async function readRecord(hash) {
  const { entries } = await readLedger([verdictKey(hash)]);
  if (!entries?.length) return null;
  const entry = fromBase64(entries[0].xdr);
  const at = after(entry, [...symbol("evidence_sha256"), ...u32(13), ...u32(32)]);
  return { level: recordedLevel(entry), evidenceSha256: at < 0 ? null : hex(entry.slice(at, at + 32)) };
}

export async function checkCase({ name, id, hash, level }) {
  const keys = [instanceKey(id), codeKey(hash), verdictKey(hash)];
  const { entries, latestLedger } = await readLedger(keys);
  const [instance, code, verdict] = keys.map((key) => entries.find((e) => e.key === key));
  const decode = (e) => e && fromBase64(e.xdr);
  const daysLeft = (e) => (e ? (((e.liveUntilLedgerSeq - latestLedger) * 5) / 86400).toFixed(1) : null);
  const found = verdict ? recordedLevel(decode(verdict)) : null;
  return {
    name,
    id,
    steps: [
      { label: "contract runs the expected code", ok: !!instance && runningHash(decode(instance)) === hash },
      { label: "code hashed again here gives the same fingerprint", ok: !!code && (await hashOfCode(decode(code))) === hash },
      { label: `recorded verdict is "${LEVELS[level]}"`, ok: found === level },
    ],
    verdictDaysLeft: daysLeft(verdict),
  };
}

async function main() {
  let failed = 0;
  for (const item of CASES) {
    const result = await checkCase(item);
    console.log(`\n${result.name}  ${result.id}`);
    for (const step of result.steps) {
      if (!step.ok) failed += 1;
      console.log(`  ${step.ok ? "PASS" : "FAIL"}  ${step.label}`);
    }
    if (result.verdictDaysLeft) console.log(`  the record stays on the ledger for about ${result.verdictDaysLeft} more days`);
  }
  console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed, read from Stellar testnet.");
  process.exit(failed ? 1 : 0);
}

if (typeof process !== "undefined" && process.argv?.[1]?.endsWith("check-chain.mjs")) {
  main().catch((error) => {
    console.error(`Couldn't finish: ${error.message}`);
    process.exit(2);
  });
}
