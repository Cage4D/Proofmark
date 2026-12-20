import { Injectable } from "@nestjs/common";
import * as StellarSdk from "@stellar/stellar-sdk";
import { env } from "../config";
import { ApiError } from "../common/api-error";

@Injectable()
export class DemoService {
  getConfig() {
    return {
      network: env().STELLAR_NETWORK,
      contracts: {
        real: { contractId: env().DEMO_VAULT_ID ?? "", name: "orbit-vault", label: "Orbit Vault" },
        copycat: { contractId: env().DEMO_COPYCAT_ID ?? "", name: "orbit-vault-copycat", label: "Orbit Vault (copycat, for the demo)" },
        usdc: { contractId: env().DEMO_TOKEN_ID ?? "", name: "demo-usdc", label: "Demo USDC" },
      },
      rpcUrl: env().STELLAR_RPC_URL,
      horizonUrl: env().HORIZON_URL,
      explorerBase: "https://stellar.expert/explorer/testnet",
      tokenCode: "USDC",
      tokenIssuer: this.issuerPublicKey(),
    };
  }

  async fund(accountId: string) {
    if (!accountId || !/^G[A-Z2-7]{55}$/.test(accountId)) {
      throw new ApiError(400, "BAD_REQUEST", "Invalid account id.");
    }
    const secret = env().DEMO_ISSUER_SECRET;
    if (!secret) {
      throw new ApiError(503, "INTERNAL", "Demo funding is not configured.");
    }

    const issuer = StellarSdk.Keypair.fromSecret(secret);
    const asset = new StellarSdk.Asset("USDC", issuer.publicKey());
    const horizon = new StellarSdk.Horizon.Server(env().HORIZON_URL);

    try {
      const issuerAccount = await horizon.loadAccount(issuer.publicKey());
      const tx = new StellarSdk.TransactionBuilder(issuerAccount, {
        fee: "100",
        networkPassphrase: env().STELLAR_NETWORK_PASSPHRASE,
      })
        .addOperation(StellarSdk.Operation.payment({ destination: accountId, asset, amount: "100" }))
        .setTimeout(60)
        .build();
      tx.sign(issuer);
      const res = await horizon.submitTransaction(tx);
      if (!res.successful) throw new Error("Payment failed");
    } catch (e: any) {
      const msg = e?.response?.data?.extras?.result_codes ? JSON.stringify(e.response.data.extras.result_codes) : (e instanceof Error ? e.message : String(e));
      if (/op_underfunded|op_no_trust|no_trust/i.test(msg)) {
        throw new ApiError(400, "BAD_REQUEST", "Account is missing the Demo USDC trustline.");
      }
      if (/op_line_full/i.test(msg)) {
        // already funded enough
      } else if (/tx_too_late|tx_bad_seq/i.test(msg)) {
        throw new ApiError(503, "RPC_DOWN", "Could not fund the account right now. Try again.");
      } else if (!/op_line_full/i.test(msg)) {
        throw new ApiError(503, "RPC_DOWN", "Could not fund the account right now. Try again.", { cause: msg });
      }
    }

    const balances = await this.getBalances(accountId, issuer.publicKey());
    return { accountId, usdcBalance: balances.usdc, xlmBalance: balances.xlm };
  }

  private async getBalances(accountId: string, issuer: string) {
    try {
      const res = await fetch(`${env().HORIZON_URL}/accounts/${encodeURIComponent(accountId)}`);
      if (!res.ok) return { usdc: "0.00", xlm: "0.00" };
      const json: any = await res.json();
      const balances = (json.balances ?? []) as Array<{ asset_type: string; balance: string; asset_code?: string; asset_issuer?: string }>;
      const native = balances.find((b) => b.asset_type === "native")?.balance ?? "0";
      const usdc = balances.find((b) => b.asset_code === "USDC" && b.asset_issuer === issuer)?.balance ?? "0";
      return { usdc: Number(usdc).toFixed(2), xlm: Number(native).toFixed(2) };
    } catch {
      return { usdc: "0.00", xlm: "0.00" };
    }
  }

  private issuerPublicKey(): string {
    const secret = env().DEMO_ISSUER_SECRET;
    if (!secret) return "";
    try { return StellarSdk.Keypair.fromSecret(secret).publicKey(); } catch { return ""; }
  }
}
