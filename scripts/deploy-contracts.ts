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
 * Redeploy only orbit-vault (keeps the existing verdicts contract and token):
 *      pnpm contracts:deploy -- --only=vault
 * Redeploy only the verdicts contract. The deploying key becomes its admin, so use one the API
 * doesn't hold, and set STELLAR_VERIFIER_ADDRESS to the key the API records with:
 *      pnpm contracts:deploy -- --only=verdicts
 *
 * The verdicts contract allowlists the verifier (`STELLAR_VERIFIER_ADDRESS`,
 * default: the deploying key) so the API can call `record()`.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import * as StellarSdk from "@stellar/stellar-sdk";

const ROOT = resolve(import.meta.dirname, "..");
const RPC = "https://soroban-testnet.stellar.org";
const PASSPHRASE = "Test SDF Network ; September 2015";
const WASM_TARGETS = ["wasm32v1-none", "wasm32-unknown-unknown"] as const;
const CONFIRM_POLL_ATTEMPTS = 60;
const CONFIRM_POLL_INTERVAL_MS = 1000;
const TX_TIMEOUT_SECONDS = 60;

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
  for (const target of WASM_TARGETS) {
    const p = resolve(ROOT, `contracts/${dir}/target/${target}/release/${name === "proofmark-verdicts" ? "proofmark_verdicts" : name.replace(/-/g, "_")}.wasm`);
    if (existsSync(p)) return p;
  }
  for (const target of WASM_TARGETS) {
    const p = resolve(ROOT, `contracts/${name}/target/${target}/release/${name}.wasm`);
    if (existsSync(p)) return p;
  }
  return "";
}

async function waitFor(txHash: string) {
  for (let i = 0; i < CONFIRM_POLL_ATTEMPTS; i++) {
    const res = await server.getTransaction(txHash);
    if (res.status === "SUCCESS") return res;
    if (res.status === "FAILED") throw new Error(`transaction ${txHash} failed`);
    await new Promise((r) => setTimeout(r, CONFIRM_POLL_INTERVAL_MS));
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
    .setTimeout(TX_TIMEOUT_SECONDS)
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
    .setTimeout(TX_TIMEOUT_SECONDS)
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
      .setTimeout(TX_TIMEOUT_SECONDS)
      .build();
    await send(tx);
    console.log(`demo-usdc SAC deployed: ${contractId}`);
  } catch (e) {
    console.log(`demo-usdc SAC already deployed (or failed to deploy): ${contractId} (${String(e).slice(0, 120)})`);
  }
  return contractId;
}

async function addVerifier(verdicts: string, verifier: string) {
  const contract = new StellarSdk.Contract(verdicts);
  const account = await server.getAccount(source.publicKey());
  const tx = new StellarSdk.TransactionBuilder(account, { fee: StellarSdk.BASE_FEE, networkPassphrase: PASSPHRASE })
    .addOperation(contract.call("add_verifier", StellarSdk.Address.fromString(verifier).toScVal()))
    .setTimeout(TX_TIMEOUT_SECONDS)
    .build();
  await send(tx);
  console.log(`verifier allowlisted on proofmark-verdicts: ${verifier}`);
}

async function deployVerdicts(): Promise<string> {
  // `add_verifier` needs the admin's signature, and this script only has the deploying key.
  if (adminAddress !== source.publicKey()) throw new Error("STELLAR_ADMIN_ADDRESS must be the deploying key.");
  const wasmHash = await uploadWasm("proofmark-verdicts");
  const verdicts = await createContract(wasmHash, [StellarSdk.Address.fromString(adminAddress).toScVal()]);
  console.log(`proofmark-verdicts: ${verdicts}`);
  await addVerifier(verdicts, process.env.STELLAR_VERIFIER_ADDRESS ?? source.publicKey());
  return verdicts;
}

function updateEnvFile(updates: Record<string, string>) {
  const envFile = resolve(ROOT, ".env.local");
  const existing = existsSync(envFile) ? readFileSync(envFile, "utf8") : "";
  const keep = existing.split("\n").filter((l) => l && !Object.keys(updates).some((k) => l.startsWith(`${k}=`)));
  const out = Object.entries(updates).map(([k, v]) => `${k}=${v}`);
  writeFileSync(envFile, [...keep, ...out, ""].join("\n"));
  console.log(`Wrote IDs to ${envFile}`);
}

async function main() {
  const onlyArg = process.argv.find((a) => a.startsWith("--only="));
  const only = onlyArg?.split("=")[1] ?? null;

  if (only === "vault") {
    // Redeploy only orbit-vault (e.g. after rebuilding with SEP-58 metadata).
    const token = process.env.DEMO_TOKEN_ID;
    if (!token) {
      console.error("DEMO_TOKEN_ID is not set in .env.local; deploy everything with `pnpm contracts:deploy` first.");
      process.exit(1);
    }
    const vaultHash = await uploadWasm("orbit-vault");
    const vault = await createContract(vaultHash, [StellarSdk.Address.fromString(token).toScVal()]);
    console.log(`orbit-vault: ${vault}`);
    updateEnvFile({ DEMO_VAULT_ID: vault });
    return;
  }

  const verdicts = await deployVerdicts();
  if (only === "verdicts") {
    updateEnvFile({ VERDICTS_CONTRACT_ID: verdicts });
    return;
  }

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

  updateEnvFile({
    VERDICTS_CONTRACT_ID: verdicts,
    DEMO_VAULT_ID: vault,
    DEMO_COPYCAT_ID: copycat,
    DEMO_TOKEN_ID: token,
  });
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
