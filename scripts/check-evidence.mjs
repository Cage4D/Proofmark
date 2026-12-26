#!/usr/bin/env node
/**
 * Checks that the evidence our API publishes is the evidence we recorded on Stellar testnet.
 *
 * Each on-chain verdict holds the SHA-256 of the checks behind it. This gets those checks from the
 * API, hashes them here, and compares the result with the hash on the ledger. No install, no keys.
 *
 * Run: node scripts/check-evidence.mjs [code fingerprint] [API address]
 */
import { CASES, LEVELS, readRecord } from "./check-chain.mjs";

const [hash, api = "https://proofmark-api-oahe.onrender.com"] = process.argv.slice(2);
const cases = hash ? [{ name: hash.slice(0, 8), hash }] : CASES;

const sha256 = async (text) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");

let failed = 0;
try {
  for (const { name, hash } of cases) {
    const [record, res] = await Promise.all([readRecord(hash), fetch(`${api}/v1/wasm/testnet/${hash}`)]);
    if (!res.ok) throw new Error(`the API answered ${res.status} for ${name}`);
    const evidence = (await res.json()).data.evidence;
    const ok = Boolean(record && evidence) && (await sha256(evidence.document)) === record.evidenceSha256;
    if (!ok) failed += 1;
    console.log(`${ok ? "PASS" : "FAIL"}  ${name}: ${record ? LEVELS[record.level] : "no record on-chain"}`);
    if (evidence) console.log(`      ${evidence.document}`);
  }
} catch (error) {
  console.error(`Couldn't finish: ${error.message}`);
  process.exit(2);
}
console.log(failed ? `\n${failed} check(s) failed` : "\nThe published evidence matches the hashes on Stellar testnet.");
process.exit(failed ? 1 : 0);
