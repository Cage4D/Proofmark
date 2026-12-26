#!/usr/bin/env node
/**
 * How many of the contracts people are using on Stellar mainnet right now can prove their code?
 * No install, no keys, and it never calls the Proofmark API.
 *
 * Run: node scripts/sample-mainnet.mjs
 *
 * Looks at 12 moments spread evenly over the past week, takes every contract that emitted an event in
 * them (so not picked by us), reads each distinct code from Stellar, and looks for the metadata a build check needs:
 *   source_repo              the repo to look up a GitHub build record for (SEP-55)
 *   bldimg + source_sha256   the image and source archive needed to rebuild it (SEP-58)
 * For codes that name a repo, it then asks GitHub whether a build record for that exact code exists.
 */
import { codeKey, instanceKey } from "./check-chain.mjs";

const RPC_URL = process.env.MAINNET_RPC_URL ?? "https://mainnet.sorobanrpc.com";
const MOMENTS = 12;
const EVENTS = 5_000;
const WASM_EXECUTABLE = Buffer.from([0, 0, 0, 0]);
// "source_repo", one byte of padding, a four-byte length, then the value.
const REPO = /source_repo[\s\S]{5}(?:github:|https:\/\/github\.com\/)([\w.-]+\/[\w.-]+)/;

async function json(url, init) {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  return res.json();
}

async function rpc(method, params) {
  const { result, error } = await json(RPC_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  if (error) throw new Error(`${method}: ${error.message}`);
  return result;
}

async function readEntries(keys, size) {
  const entries = [];
  for (let i = 0; i < keys.length; i += size) {
    entries.push(...(await rpc("getLedgerEntries", { keys: keys.slice(i, i + size) })).entries);
  }
  return entries.map(({ xdr }) => Buffer.from(xdr, "base64"));
}

const { oldestLedger, latestLedger } = await rpc("getHealth");
const step = Math.floor((latestLedger - oldestLedger) / MOMENTS);
const active = new Set();
for (let i = 1; i <= MOMENTS; i++) {
  // The last moment stops a little early, so it still has a full page of events after it.
  const { events } = await rpc("getEvents", {
    startLedger: oldestLedger + step * i - 50,
    filters: [{ type: "contract" }],
    pagination: { limit: EVENTS },
  });
  for (const { contractId } of events) active.add(contractId);
}
const ids = [...active];

// Payments of an ordinary asset emit events too, even when its contract was never created. Those have no entry.
const instances = await readEntries(ids.map(instanceKey), 100);
const hashes = new Set();
let custom = 0;
for (const entry of instances) {
  // LedgerEntryData, extension, contract address, key, durability, then the instance and its executable.
  const executable = entry.subarray(4 + 4 + 4 + 32 + 4 + 4 + 4);
  if (!executable.subarray(0, 4).equals(WASM_EXECUTABLE)) continue;
  custom += 1;
  hashes.add(executable.subarray(4, 36).toString("hex"));
}

const codes = await readEntries([...hashes].map(codeKey), 10);
const repos = [];
let named = 0;
let withRebuild = 0;
for (const code of codes) {
  if (code.includes("bldimg") && code.includes("source_sha256")) withRebuild += 1;
  const hash = [...hashes].find((h) => code.includes(Buffer.from(h, "hex")));
  const repo = REPO.exec(code.toString("latin1"))?.[1];
  if (code.includes("source_repo")) named += 1;
  if (repo) repos.push({ repo, hash });
}

let withRecord = 0;
for (const { repo, hash } of repos) {
  const res = await fetch(`https://api.github.com/repos/${repo}/attestations/sha256:${hash}`);
  if (res.ok && (await res.json()).attestations?.length) withRecord += 1;
  else if (!res.ok && res.status !== 404) throw new Error(`GitHub answered ${res.status}`);
}

console.log(`Mainnet, ${MOMENTS} moments between ledgers ${oldestLedger} and ${latestLedger}, read on ${new Date().toISOString().slice(0, 10)}`);
console.log(`${custom} active contracts with their own code, running ${codes.length} distinct codes`);
console.log(`  ${named} name a source repo`);
console.log(`  ${withRecord} have a GitHub build record for that exact code`);
console.log(`  ${withRebuild} carry what a rebuild needs`);
