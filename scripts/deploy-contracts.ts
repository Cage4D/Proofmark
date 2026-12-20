/**
 * Build and deploy the Proofmark contracts to Stellar testnet, then write
 * their IDs to .env.local at the repo root (gitignored).
 *
 * Uses @stellar/stellar-sdk directly (uploadContractWasm + createContract), so
 * no Stellar CLI binary is required. Needs a funded source key:
 *   STELLAR_SOURCE_SECRET=S... (testnet only; never commit)
 * and built Wasm at contracts/<name>/target/wasm32v1-none/release/<name>.wasm
 * (or wasm32-unknown-unknown).
 *
 * Run: pnpm contracts:deploy
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import * as StellarSdk from "@stellar/stellar-sdk";

const ROOT = resolve(import.meta.dirname, "..");
const RPC = "https://soroban-testnet.stellar.org";
const PASSPHRASE = "Test SDF Network ; September 2015";

function loadLocalEnv() {
  const file = resolve(ROOT, ".env.local");
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
  }
}
loadLocalEnv();

const sourceSecret = process.env.STELLAR_SOURCE_SECRET;
if (!sourceSecret) {
  console.error("Set STELLAR_SOURCE_SECRET (testnet) in the environment or .env.local first.");
  process.exit(1);
}
const issuer = process.env.DEMO_ISSUER_ADDRESS;
if (!issuer) {
  console.error("Set DEMO_ISSUER_ADDRESS (public G...) in the environment or .env.local first.");
  process.exit(1);
}

const server = new StellarSdk.rpc.Server(RPC);
const source = StellarSdk.Keypair.fromSecret(sourceSecret);
const adminAddress = process.env.STELLAR_ADMIN_ADDRESS ?? source.publicKey();

function wasmPath(name: string): string {
  const dir = name === "proofmark-verdicts" ? "verdicts" : name;
  for (const target of ["wasm32v1-none", "wasm32-unknown-unknown"]) {
    const p = resolve(ROOT, `contracts/${dir}/target/${target}/release/${name === "proofmark-verdicts" ? "proofmark_verdicts" : name.replace(/-/g, "_")}.wasm`);
    if (existsSync(p)) return p;
  }
  for (const target of ["wasm32v1-none", "wasm32-unknown-unknown"]) {
    const p = resolve(ROOT, `contracts/${name}/target/${target}/release/${name}.wasm`);
    if (existsSync(p)) return p;
  }
  return "";
}

async function waitFor(txHash: string) {
  for (let i = 0; i < 60; i++) {
    const res = await server.getTransaction(txHash);
    if (res.status === "SUCCESS") return res;
    if (res.status === "FAILED") throw new Error(`transaction ${txHash} failed`);
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`transaction ${txHash} timed out`);
}

async function send(tx: StellarSdk.Transaction) {
  const prepared = await server.prepareTransaction(tx);
  prepared.sign(source);
  const sent = await server.sendTransaction(prepared);
  if (sent.status === "ERROR") throw new Error("sendTransaction returned ERROR");
  return waitFor(sent.hash);
}

async function uploadWasm(name: string): Promise<string> {
  const path = wasmPath(name);
  if (!path) {
    console.error(`Missing built Wasm for ${name}. Build it first (cargo build --release --target wasm32v1-none --manifest-path contracts/${name}/Cargo.toml).`);
    process.exit(1);
  }
  const wasm = readFileSync(path);
  const account = await server.getAccount(source.publicKey());
  const tx = new StellarSdk.TransactionBuilder(account, { fee: StellarSdk.BASE_FEE, networkPassphrase: PASSPHRASE })
    .addOperation(StellarSdk.Operation.uploadContractWasm({ wasm }))
    .setTimeout(60)
    .build();
  const res = await send(tx);
  if (res.status !== "SUCCESS") throw new Error(`upload failed: ${JSON.stringify(res)}`);
  const hash = (res as unknown as { returnValue?: StellarSdk.xdr.ScVal }).returnValue;
  const wasmHash = hash ? StellarSdk.scValToNative(hash) as Buffer : StellarSdk.hash(wasm);
  console.log(`uploaded ${name}: ${Buffer.from(wasmHash).toString("hex")}`);
  return Buffer.from(wasmHash).toString("hex");
}

async function createContract(wasmHash: string, constructorArgs: StellarSdk.xdr.ScVal[]): Promise<string> {
  const account = await server.getAccount(source.publicKey());
  const op = StellarSdk.Operation.createCustomContract({ wasmHash: Buffer.from(wasmHash, "hex"), constructorArgs, address: StellarSdk.Address.fromString(source.publicKey()) });
  const tx = new StellarSdk.TransactionBuilder(account, { fee: StellarSdk.BASE_FEE, networkPassphrase: PASSPHRASE })
    .addOperation(op)
    .setTimeout(60)
    .build();
  const res = await send(tx);
  const created = (res as unknown as { returnValue?: StellarSdk.xdr.ScVal }).returnValue;
  if (!created) throw new Error("no contract ID returned");
  return StellarSdk.Address.fromScVal(created).toString();
}

async function deployStellarAsset(issuerAddress: string): Promise<string> {
  // The SAC id is derived deterministically, but the asset contract must still be
  // DEPLOYED: the vault calls token::Client::transfer on it, and an undeployed SAC
  // fails simulation with HostError: Error(Storage, MissingValue).
  const asset = new StellarSdk.Asset("USDC", issuerAddress);
  const contractId = asset.contractId(PASSPHRASE);
  try {
    const account = await server.getAccount(source.publicKey());
    const tx = new StellarSdk.TransactionBuilder(account, { fee: StellarSdk.BASE_FEE, networkPassphrase: PASSPHRASE })
      .addOperation(StellarSdk.Operation.createStellarAssetContract({ asset }))
      .setTimeout(60)
      .build();
    await send(tx);
    console.log(`demo-usdc SAC deployed: ${contractId}`);
  } catch (e) {
    console.log(`demo-usdc SAC already deployed (or failed to deploy): ${contractId} (${String(e).slice(0, 120)})`);
  }
  return contractId;
}

async function main() {
  const verdictsHash = await uploadWasm("proofmark-verdicts");
  const verdicts = await createContract(verdictsHash, [StellarSdk.Address.fromString(adminAddress).toScVal()]);
  console.log(`proofmark-verdicts: ${verdicts}`);

  const token = await deployStellarAsset(issuer);
  const vaultHash = await uploadWasm("orbit-vault");
  const vault = await createContract(vaultHash, [StellarSdk.Address.fromString(token).toScVal()]);
  console.log(`orbit-vault: ${vault}`);
  const copycatHash = await uploadWasm("orbit-vault-copycat");
  const copycat = await createContract(copycatHash, [
    StellarSdk.Address.fromString(token).toScVal(),
    StellarSdk.Address.fromString(adminAddress).toScVal(),
  ]);
  console.log(`orbit-vault-copycat: ${copycat}`);

  const out = [
    `VERDICTS_CONTRACT_ID=${verdicts}`,
    `DEMO_VAULT_ID=${vault}`,
    `DEMO_COPYCAT_ID=${copycat}`,
    `DEMO_TOKEN_ID=${token}`,
  ].join("\n");
  const envFile = resolve(ROOT, ".env.local");
  const existing = existsSync(envFile) ? readFileSync(envFile, "utf8") : "";
  const lines = existing.split("\n").filter((l) => !/^(VERDICTS_CONTRACT_ID|DEMO_VAULT_ID|DEMO_COPYCAT_ID|DEMO_TOKEN_ID)=/.test(l));
  writeFileSync(envFile, [...lines.filter(Boolean), out, ""].join("\n"));
  console.log(`Wrote IDs to ${envFile}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
