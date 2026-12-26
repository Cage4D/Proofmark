import { Injectable } from "@nestjs/common";
import * as StellarSdk from "@stellar/stellar-sdk";
import { inAccountOrder } from "../common/account-queue";
import { ApiError } from "../common/api-error";
import { errorMessage } from "../common/error-utils";
import { env } from "../config";

const ACCOUNT_ID_PATTERN = /^G[A-Z2-7]{55}$/;
const DEMO_ASSET_CODE = "USDC";
const DEMO_FUND_AMOUNT = "100";
const DEMO_TX_FEE = "100";
const DEMO_TX_TIMEOUT_SECONDS = 60;
const STALE_SEQUENCE_WAIT_MS = 6000;
const EXPLORER_TESTNET_BASE = "https://stellar.expert/explorer/testnet";

type HorizonBalance = {
  asset_type: string;
  balance: string;
  asset_code?: string;
  asset_issuer?: string;
};

type HorizonAccountResponse = {
  balances?: HorizonBalance[];
};

type HorizonErrorResponse = {
  response?: {
    data?: {
      extras?: {
        result_codes?: unknown;
      };
    };
  };
};

function horizonErrorMessage(error: unknown): string {
  const resultCodes = (error as HorizonErrorResponse | null)?.response?.data?.extras?.result_codes;
  return resultCodes ? JSON.stringify(resultCodes) : errorMessage(error);
}

@Injectable()
export class DemoService {
  getConfig() {
    return {
      network: env().STELLAR_NETWORK,
      contracts: {
        real: { contractId: env().DEMO_VAULT_ID ?? "", name: "orbit-vault", label: "Orbit Vault" },
        copycat: {
          contractId: env().DEMO_COPYCAT_ID ?? "",
          name: "orbit-vault-copycat",
          label: "Orbit Vault (copycat, for the demo)",
        },
        usdc: { contractId: env().DEMO_TOKEN_ID ?? "", name: "demo-usdc", label: "Demo USDC" },
      },
      rpcUrl: env().STELLAR_RPC_URL,
      horizonUrl: env().HORIZON_URL,
      explorerBase: EXPLORER_TESTNET_BASE,
      tokenCode: DEMO_ASSET_CODE,
      tokenIssuer: this.issuerPublicKey(),
    };
  }

  async fund(accountId: string) {
    if (!accountId || !ACCOUNT_ID_PATTERN.test(accountId)) {
      throw new ApiError(400, "BAD_REQUEST", "Invalid account id.");
    }
    const secret = env().DEMO_ISSUER_SECRET;
    if (!secret) {
      throw new ApiError(503, "INTERNAL", "Demo funding is not configured.");
    }

    const issuer = StellarSdk.Keypair.fromSecret(secret);
    const asset = new StellarSdk.Asset(DEMO_ASSET_CODE, issuer.publicKey());
    const horizon = new StellarSdk.Horizon.Server(env().HORIZON_URL);

    const pay = async () => {
      const tx = new StellarSdk.TransactionBuilder(await horizon.loadAccount(issuer.publicKey()), {
        fee: DEMO_TX_FEE,
        networkPassphrase: env().STELLAR_NETWORK_PASSPHRASE,
      })
        .addOperation(StellarSdk.Operation.payment({ destination: accountId, asset, amount: DEMO_FUND_AMOUNT }))
        .setTimeout(DEMO_TX_TIMEOUT_SECONDS)
        .build();
      tx.sign(issuer);
      const response = await horizon.submitTransaction(tx);
      if (!response.successful) throw new Error("Payment failed");
    };

    try {
      await inAccountOrder(issuer.publicKey(), async () => {
        try {
          await pay();
        } catch (error) {
          // Horizon can be a ledger behind the server that took our last transaction.
          if (!/tx_bad_seq/i.test(horizonErrorMessage(error))) throw error;
          await new Promise((resolve) => setTimeout(resolve, STALE_SEQUENCE_WAIT_MS));
          await pay();
        }
      });
    } catch (error) {
      const msg = horizonErrorMessage(error);
      if (/op_underfunded|op_no_trust|no_trust/i.test(msg)) {
        throw new ApiError(400, "BAD_REQUEST", "Account is missing the Demo USDC trustline.");
      }
      if (/op_line_full/i.test(msg)) {
        // Account already holds the maximum balance on this trustline.
      } else {
        throw new ApiError(503, "RPC_DOWN", "Could not fund the account right now. Try again.", { cause: msg });
      }
    }

    const balances = await this.getBalances(accountId, issuer.publicKey());
    return { accountId, usdcBalance: balances.usdc, xlmBalance: balances.xlm };
  }

  private async getBalances(accountId: string, issuer: string) {
    try {
      const response = await fetch(`${env().HORIZON_URL}/accounts/${encodeURIComponent(accountId)}`);
      if (!response.ok) return { usdc: "0.00", xlm: "0.00" };
      const body = (await response.json()) as HorizonAccountResponse;
      const balances = body.balances ?? [];
      const native = balances.find((b) => b.asset_type === "native")?.balance ?? "0";
      const usdc =
        balances.find((b) => b.asset_code === DEMO_ASSET_CODE && b.asset_issuer === issuer)?.balance ?? "0";
      return { usdc: Number(usdc).toFixed(2), xlm: Number(native).toFixed(2) };
    } catch {
      // Funding already succeeded; return zeroes if the follow-up balance read fails.
      return { usdc: "0.00", xlm: "0.00" };
    }
  }

  private issuerPublicKey(): string {
    const secret = env().DEMO_ISSUER_SECRET;
    if (!secret) return "";
    try {
      return StellarSdk.Keypair.fromSecret(secret).publicKey();
    } catch {
      return "";
    }
  }
}
