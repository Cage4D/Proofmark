"use client";

import { Button } from "../Button";
import { CopyField } from "../CopyButton";
import type { Balances, SetupStep } from "@/lib/demo";
import { shortId } from "@/lib/format";

const STEPS: { id: SetupStep; doing: string; failed: string }[] = [
  { id: "creating", doing: "Creating a testnet account…", failed: "creating a testnet account" },
  { id: "friendbot", doing: "Getting test XLM…", failed: "getting test XLM" },
  { id: "trustline", doing: "Adding Demo USDC…", failed: "adding Demo USDC" },
  { id: "funding", doing: "Sending you 100 Demo USDC…", failed: "sending you 100 Demo USDC" },
];

export const formatAmount = (n: number | null) =>
  n === null ? "—" : new Intl.NumberFormat("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);

export function AccountCard({ status, step, error, address, balances, wallet, walletBusy, onRetry, onReset, onWallet }: {
  status: "idle" | "setting-up" | "ready" | "failed";
  step: SetupStep;
  error?: string;
  address?: string;
  balances: Balances;
  wallet: boolean;
  walletBusy: boolean;
  onRetry: () => void;
  onReset: () => void;
  onWallet: () => void;
}) {
  const current = STEPS.findIndex((s) => s.id === step);

  return (
    <section className="account" aria-labelledby="account-title">
      <div className="account-who">
        <h2 id="account-title">{wallet ? "Your wallet" : "Your test account"}</h2>
        {address && <p className="mono"><CopyField value={address} display={shortId(address)} label="account address" /></p>}
      </div>

      {status === "ready" ? (
        <dl className="account-balances">
          <div><dt>Demo USDC</dt><dd>{formatAmount(balances.usdc)}</dd></div>
          <div><dt>Test XLM</dt><dd>{formatAmount(balances.xlm)}</dd></div>
        </dl>
      ) : status === "failed" ? (
        <div className="account-failed" role="alert">
          <p>We couldn&apos;t set up your test account ({STEPS[current].failed}). {error}</p>
          <Button variant="outline" small onClick={onRetry}>Try again</Button>
        </div>
      ) : (
        <ol className="account-steps" aria-live="polite">
          {STEPS.map((s, i) => (
            <li key={s.id} data-state={i < current ? "done" : i === current ? "now" : "next"} aria-current={i === current ? "step" : undefined}>{s.doing}</li>
          ))}
        </ol>
      )}

      <div className="account-actions">
        {!wallet && status === "ready" && <Button variant="ghost" small onClick={onReset}>Reset account</Button>}
        <Button variant="ghost" small onClick={onWallet} disabled={walletBusy}>{wallet ? "Use the test account" : "Use a real wallet"}</Button>
      </div>
    </section>
  );
}
