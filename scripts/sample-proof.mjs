#!/usr/bin/env node
/**
 * How many Stellar testnet contracts could prove their code today?
 * No install, no keys, and it never calls the Proofmark API.
 *
 * Run: node scripts/sample-proof.mjs
 *
 * Takes 1,000 contracts from Stellar Expert's public list (in address order, so not picked by us),
 * reads each distinct code from Stellar, and looks for the metadata a build check needs:
 *   source_repo              the repo to look up a GitHub build record for (SEP-55)
 *   bldimg + source_sha256   the image and source archive needed to rebuild it (SEP-58)
 * Naming a repo isn't proof yet, so these counts are the most that could be verified, not the number that are.
 */
import { RPC_URL, codeKey } from "./check-chain.mjs";

const LIST = "https://api.stellar.expert/explorer/testnet/contract?order=desc&limit=200";
const PAGES = 5;

async function json(url, init) {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  return res.json();
}

const codes = new Set();
let contracts = 0;
let cursor = "";
for (let page = 0; page < PAGES; page++) {
  const { _embedded } = await json(`${LIST}${cursor && `&cursor=${cursor}`}`);
  if (!_embedded.records.length) break;
  for (const { wasm } of _embedded.records) if (wasm) codes.add(wasm);
  contracts += _embedded.records.length;
  cursor = _embedded.records.at(-1).paging_token;
}

let read = 0;
let withRepo = 0;
let withRebuild = 0;
const hashes = [...codes];
for (let i = 0; i < hashes.length; i += 20) {
  const keys = hashes.slice(i, i + 20).map(codeKey);
  const { result, error } = await json(RPC_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getLedgerEntries", params: { keys } }),
  });
  if (error) throw new Error(error.message);
  for (const { xdr } of result.entries) {
    const code = Buffer.from(xdr, "base64");
    read += 1;
    if (code.includes("source_repo")) withRepo += 1;
    if (code.includes("bldimg") && code.includes("source_sha256")) withRebuild += 1;
  }
}

console.log(`${contracts} testnet contracts, ${read} distinct codes read from Stellar`);
console.log(`  ${withRepo} name a source repo`);
console.log(`  ${withRebuild} carry what a rebuild needs`);
