import {
  Address, Asset, BASE_FEE, Contract, Horizon, Keypair, Networks, Operation, TransactionBuilder, nativeToScVal, rpc, scValToNative, xdr,
} from "@stellar/stellar-sdk";
import type { DemoConfig } from "@proofmark/shared";
import { api, apiErrorStatus } from "./api";

/** Everything the demo does on Stellar testnet. Secret keys stay in this browser and are never sent anywhere. */

export const DEPOSIT = 10;
const UNITS = 10_000_000; // seven decimals, like every classic Stellar asset
const CONFIRM_TRIES = 20;
const TX_LIFETIME = 300; // long enough to read the Guard before deciding

const networkPassphrase = Networks.TESTNET;
const rpcServer = (c: DemoConfig) => new rpc.Server(c.rpcUrl ?? "https://soroban-testnet.stellar.org");
const horizon = (c: DemoConfig) => new Horizon.Server(c.horizonUrl ?? "https://horizon-testnet.stellar.org");

export type Balances = { usdc: number | null; xlm: number | null };
export type SetupStep = "creating" | "friendbot" | "trustline" | "funding";

export class SetupError extends Error {}

async function loadAccount(config: DemoConfig, address: string) {
  try {
    return await horizon(config).loadAccount(address);
  } catch (error) {
    if ((error as { response?: { status?: number } }).response?.status === 404) return null;
    throw new SetupError("Stellar testnet isn't answering right now. Try again in a minute.");
  }
}

/** Asked over RPC, because Horizon answers 404 for a new account and the browser logs that as an error. */
async function accountExists(config: DemoConfig, address: string): Promise<boolean> {
  const accountId = Keypair.fromPublicKey(address).xdrAccountId();
  const key = xdr.LedgerKey.account(new xdr.LedgerKeyAccount({ accountId }));
  try {
    return (await rpcServer(config).getLedgerEntries(key)).entries.length > 0;
  } catch {
    throw new SetupError("Stellar testnet isn't answering right now. Try again in a minute.");
  }
}

type Account = NonNullable<Awaited<ReturnType<typeof loadAccount>>>;

const usdcLine = (config: DemoConfig, account: Account) =>
  account.balances.find((b) => "asset_code" in b && b.asset_code === (config.tokenCode ?? "USDC") && b.asset_issuer === config.tokenIssuer);

export async function readBalances(config: DemoConfig, address: string): Promise<Balances> {
  const account = await loadAccount(config, address);
  if (!account) return { usdc: null, xlm: null };
  const xlm = account.balances.find((b) => b.asset_type === "native");
  const usdc = usdcLine(config, account);
  return { xlm: xlm ? Number(xlm.balance) : 0, usdc: config.tokenIssuer ? Number(usdc?.balance ?? 0) : null };
}

/** Takes a fresh or returning throwaway account to "has test XLM, trusts Demo USDC, holds Demo USDC". */
export async function setUpAccount(config: DemoConfig, keypair: Keypair, onStep: (step: SetupStep) => void): Promise<Balances> {
  const address = keypair.publicKey();

  onStep("friendbot");
  if (!(await accountExists(config, address))) {
    const funded = await fetch(`https://friendbot.stellar.org?addr=${encodeURIComponent(address)}`).catch(() => null);
    if (!funded?.ok) throw new SetupError("The testnet faucet isn't answering right now. Try again in a minute.");
  }

  onStep("trustline");
  if (config.tokenIssuer) {
    const account = await loadAccount(config, address);
    if (account && !usdcLine(config, account)) {
      const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase })
        .addOperation(Operation.changeTrust({ asset: new Asset(config.tokenCode ?? "USDC", config.tokenIssuer) }))
        .setTimeout(TX_LIFETIME)
        .build();
      tx.sign(keypair);
      await horizon(config).submitTransaction(tx).catch(() => {
        throw new SetupError("Testnet didn't accept the Demo USDC setup. Try again.");
      });
    }
  }

  onStep("funding");
  const before = await readBalances(config, address);
  if ((before.usdc ?? 0) >= DEPOSIT) return before;
  try {
    const funded = await api.demoFund(address).catch(async (error) => {
      // Every visitor is paid from one account, so two at once can collide. The payment may still have landed.
      if (apiErrorStatus(error) !== 503) throw error;
      const now = await readBalances(config, address);
      if ((now.usdc ?? 0) >= DEPOSIT) return { usdcBalance: now.usdc, xlmBalance: now.xlm };
      return api.demoFund(address);
    });
    const after = await readBalances(config, address);
    return { xlm: after.xlm ?? Number(funded.xlmBalance), usdc: after.usdc ?? Number(funded.usdcBalance) };
  } catch (error) {
    if (apiErrorStatus(error) === 429) throw new SetupError("Test funds are limited per hour. Try again later.");
    throw error instanceof SetupError ? error : new SetupError("We couldn't send Demo USDC. Try again in a minute.");
  }
}

/** The unsigned deposit, ready for the Guard to inspect. */
export async function buildDeposit(config: DemoConfig, vaultId: string, from: string): Promise<string> {
  const server = rpcServer(config);
  const tx = new TransactionBuilder(await server.getAccount(from), { fee: BASE_FEE, networkPassphrase })
    .addOperation(new Contract(vaultId).call("deposit", new Address(from).toScVal(), nativeToScVal(DEPOSIT * UNITS, { type: "i128" })))
    .setTimeout(TX_LIFETIME)
    .build();
  const simulated = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(simulated)) throw new Error("This deposit would fail on testnet, so there is nothing to sign.");
  return rpc.assembleTransaction(tx, simulated).build().toXDR();
}

/** Null when the vault can't be read, so the page never shows a balance it didn't get. */
export async function readVaultBalance(config: DemoConfig, vaultId: string, of: string): Promise<number | null> {
  try {
    const server = rpcServer(config);
    const tx = new TransactionBuilder(await server.getAccount(of), { fee: BASE_FEE, networkPassphrase })
      .addOperation(new Contract(vaultId).call("balance", new Address(of).toScVal()))
      .setTimeout(30)
      .build();
    const result = await server.simulateTransaction(tx);
    if (rpc.Api.isSimulationError(result) || !result.result) return null;
    return Number(scValToNative(result.result.retval)) / UNITS;
  } catch {
    return null;
  }
}

export function signLocally(unsignedXdr: string, secret: string): string {
  const tx = TransactionBuilder.fromXDR(unsignedXdr, networkPassphrase);
  tx.sign(Keypair.fromSecret(secret));
  return tx.toXDR();
}

/** `confirmed` is false when testnet took the transaction but hasn't said how it ended. That is not a success. */
export async function submit(config: DemoConfig, signedXdr: string): Promise<{ hash: string; confirmed: boolean }> {
  const server = rpcServer(config);
  const sent = await server.sendTransaction(TransactionBuilder.fromXDR(signedXdr, networkPassphrase));
  if (sent.status === "ERROR") throw new Error("Testnet rejected the transaction. Nothing left your account.");
  if (sent.status === "TRY_AGAIN_LATER") throw new Error("Testnet is busy. Nothing left your account. Try again in a minute.");
  for (let i = 0; i < CONFIRM_TRIES; i++) {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const { status } = await server.getTransaction(sent.hash).catch(() => ({ status: "NOT_FOUND" }));
    if (status === "SUCCESS") return { hash: sent.hash, confirmed: true };
    if (status === "FAILED") throw new Error("The deposit failed on testnet. Your USDC is still in your account.");
  }
  return { hash: sent.hash, confirmed: false };
}
