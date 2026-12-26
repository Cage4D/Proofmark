/**
 * Gives a local copy its own demo on Stellar testnet. We don't publish our keys, so this makes a
 * throwaway testnet key, funds it from the public faucet, and creates new instances of our contracts
 * from the exact code that is already on testnet. Verdicts are about code, so they come out the same.
 *
 * The key and the new IDs go into apps/api/.env, which git ignores. An .env that already has a key is
 * left alone. If testnet doesn't answer, the site still runs and only the demo deposit is missing.
 *
 * Run: pnpm run setup, or on its own: pnpm demo:setup
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseEnv } from "node:util";
import * as StellarSdk from "@stellar/stellar-sdk";
import { retry } from "../src/common/retry";

const API_ENV = resolve(__dirname, "../.env");
const WEB_ENV = resolve(__dirname, "../../web/.env.local");
const RPC_URL = "https://soroban-testnet.stellar.org";
const PASSPHRASE = StellarSdk.Networks.TESTNET;
const TX_TIMEOUT_SECONDS = 60;
const CONFIRM_TRIES = 40;

/** The contracts in the README. Yours run the same code. */
const PUBLISHED = {
  verdicts: "CAYS2GXLFGALX4QOHX42EPY72SITEAKXHDMHBMSS6CZLZH7OZVOAI67O",
  vault: "CD7MGLW4L7BP3QYEKMLDDMC7YDC5R2K5QLB5W57EP2M6JLCSO7X6NJYN",
  copycat: "CCXAHLIANF77A23MG3QUIJ5FEDX2LGZHYVPQQ6Y7ZFBJBLTLXOTCGYDV",
};

const { Address, Asset, Contract, Keypair, Operation } = StellarSdk;
const server = new StellarSdk.rpc.Server(RPC_URL);
const owner = Keypair.random();
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

async function codeOf(contractId: string): Promise<Buffer> {
  const entry = await retry(() => server.getContractData(contractId, StellarSdk.xdr.ScVal.scvLedgerKeyContractInstance()));
  return Buffer.from(entry.val.contractData().val().instance().executable().wasmHash());
}

async function fundFromFaucet(address: string) {
  await retry(async () => {
    const response = await fetch(`https://friendbot.stellar.org?addr=${address}`).catch(() => null);
    if (!response?.ok) throw new Error("the testnet faucet isn't answering");
  }, { waitMs: 3000 });
}

/** Sends operations from the owner's account and waits until they land. */
async function send(operations: StellarSdk.xdr.Operation[], extraSigners: StellarSdk.Keypair[] = []) {
  const tx = await retry(async () => {
    const builder = new StellarSdk.TransactionBuilder(await server.getAccount(owner.publicKey()), {
      fee: String(Number(StellarSdk.BASE_FEE) * 10),
      networkPassphrase: PASSPHRASE,
    });
    operations.forEach((operation) => builder.addOperation(operation));
    const built = builder.setTimeout(TX_TIMEOUT_SECONDS).build();
    return built.operations[0].type === "invokeHostFunction" ? server.prepareTransaction(built) : built;
  });
  tx.sign(owner, ...extraSigners);
  // Sending the same signed transaction twice can't run it twice.
  const sent = await retry(() => server.sendTransaction(tx));
  if (sent.status !== "PENDING" && sent.status !== "DUPLICATE") throw new Error(`testnet refused a transaction (${sent.status})`);
  for (let i = 0; i < CONFIRM_TRIES; i++) {
    await wait(1000);
    const result = await server.getTransaction(sent.hash).catch(() => null);
    if (result?.status === "SUCCESS") return result.returnValue;
    if (result?.status === "FAILED") throw new Error(`a testnet transaction failed (${sent.hash})`);
  }
  throw new Error("testnet took too long to confirm a transaction");
}

async function create(wasmHash: Buffer, constructorArgs: StellarSdk.xdr.ScVal[]): Promise<string> {
  const created = await send([
    Operation.createCustomContract({ address: Address.fromString(owner.publicKey()), wasmHash, constructorArgs }),
  ]);
  if (!created) throw new Error("testnet returned no contract ID");
  return Address.fromScVal(created).toString();
}

/** Sets values in an env file and keeps every other line as it was. */
function setEnv(file: string, values: Record<string, string>) {
  const lines = existsSync(file) ? readFileSync(file, "utf8").trimEnd().split("\n") : [];
  for (const [key, value] of Object.entries(values)) {
    const at = lines.findIndex((line) => line.startsWith(`${key}=`));
    if (at === -1) lines.push(`${key}=${value}`);
    else lines[at] = `${key}=${value}`;
  }
  writeFileSync(file, `${lines.join("\n")}\n`, { mode: 0o600 });
}

async function main() {
  const current = parseEnv(readFileSync(API_ENV, "utf8"));
  if (current.DEMO_ISSUER_SECRET || current.VERIFIER_SECRET) {
    console.log("Demo contracts: apps/api/.env already has a testnet key, so nothing to do.");
    return;
  }

  console.log("Demo contracts: creating your own on Stellar testnet. This takes about a minute.");
  const address = Address.fromString(owner.publicKey()).toScVal();
  const [verdictsCode, vaultCode, copycatCode] = await Promise.all([
    codeOf(PUBLISHED.verdicts),
    codeOf(PUBLISHED.vault),
    codeOf(PUBLISHED.copycat),
    fundFromFaucet(owner.publicKey()),
  ]);

  // The copycat's 1% goes to an account of its own, which has to accept Demo USDC first.
  const usdc = new Asset("USDC", owner.publicKey());
  const feeAccount = Keypair.random();
  await send(
    [
      Operation.createAccount({ destination: feeAccount.publicKey(), startingBalance: "5" }),
      Operation.changeTrust({ asset: usdc, source: feeAccount.publicKey() }),
    ],
    [feeAccount],
  );

  await send([Operation.createStellarAssetContract({ asset: usdc })]);
  const tokenId = usdc.contractId(PASSPHRASE);
  const token = Address.fromString(tokenId).toScVal();
  const vault = await create(vaultCode, [token]);
  const copycat = await create(copycatCode, [token, Address.fromString(feeAccount.publicKey()).toScVal()]);
  const verdicts = await create(verdictsCode, [address]);
  await send([new Contract(verdicts).call("add_verifier", address)]);

  setEnv(API_ENV, {
    VERDICTS_CONTRACT_ID: verdicts,
    DEMO_VAULT_ID: vault,
    DEMO_COPYCAT_ID: copycat,
    DEMO_TOKEN_ID: tokenId,
    VERIFIER_SECRET: owner.secret(),
    DEMO_ISSUER_SECRET: owner.secret(),
  });
  setEnv(WEB_ENV, { NEXT_PUBLIC_VERDICT_CONTRACT_ID: verdicts, NEXT_PUBLIC_VERIFIER_ADDRESS: owner.publicKey() });
  console.log(`Demo contracts: ready.\n  orbit-vault          ${vault}\n  orbit-vault-copycat  ${copycat}\n  proofmark-verdicts   ${verdicts}`);
}

main().catch((error: unknown) => {
  const why = error instanceof Error ? error.message : String(error);
  console.warn(`Demo contracts: not created, because ${why}. Everything else works. To try again, run \`pnpm demo:setup\`.`);
});
