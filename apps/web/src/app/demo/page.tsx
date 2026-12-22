"use client";

import "./demo.css";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { DemoConfig } from "@proofmark/shared";
import { Button, ButtonLink } from "@/components/Button";
import { GuardModal } from "@/components/GuardDialog";
import { Message } from "@/components/Message";
import { notify } from "@/components/Toast";
import { WaitNote } from "@/components/WaitNote";
import { AccountCard } from "@/components/demo/AccountCard";
import { VaultCard } from "@/components/demo/VaultCard";
import { readBalances, readVaultBalance } from "@/lib/demo";
import { useDemoStore, type Outcomes } from "@/lib/demoStore";
import { shortId } from "@/lib/format";
import { txUrl } from "@/lib/links";
import { useDemoConfig } from "@/lib/queries";
import { DEMO_VAULTS, useDemoDeposit, type DemoVaultId } from "./useDemoDeposit";

/** What to do after each deposit: copycat first, then the real vault, then its proof. */
function nextStep(vault: DemoVaultId, outcomes: Outcomes, realId: string) {
  if (vault === "real") {
    return outcomes.real === "deposited" && <>Done. <Link href={`/c/testnet/${realId}`}>See the proof behind this vault</Link></>;
  }
  if (!outcomes.copycat || outcomes.real === "deposited") return null;
  return (
    <>
      {outcomes.copycat === "stopped" ? "Nothing left your account. " : "This vault kept 1% of that deposit. "}
      <a href="#vault-real">Now try the real Orbit Vault</a>
    </>
  );
}

function Demo({ config }: { config: DemoConfig }) {
  const account = useDemoStore();
  const [wallet, setWallet] = useState<string | null>(null);
  const [walletBusy, setWalletBusy] = useState(false);

  const { setUp } = account;
  useEffect(() => {
    void setUp(config);
  }, [setUp, config]);

  const address = wallet ?? account.address;
  const ready = wallet !== null || account.status === "ready";

  const balances = useQuery({
    queryKey: ["demo-balances", address],
    queryFn: async () => {
      const [own, real, copycat] = await Promise.all([
        readBalances(config, address!).catch(() => ({ usdc: null, xlm: null })),
        readVaultBalance(config, config.contracts.real.contractId, address!),
        readVaultBalance(config, config.contracts.copycat.contractId, address!),
      ]);
      return { own, real, copycat };
    },
    enabled: ready && !!address,
  });

  const own = {
    usdc: balances.data?.own.usdc ?? (wallet ? null : account.balances.usdc),
    xlm: balances.data?.own.xlm ?? (wallet ? null : account.balances.xlm),
  };

  const { deposit, acknowledged, setAcknowledged, signing, errors, inspect, close, sign } = useDemoDeposit({
    config,
    address,
    wallet,
    secret: account.secret,
    addLog: account.addLog,
    setOutcome: account.setOutcome,
  });

  // One white button at a time: the copycat until it has been tried, then the real vault.
  const suggested: DemoVaultId = account.outcomes.copycat ? "real" : "copycat";

  async function toggleWallet() {
    if (wallet) return setWallet(null);
    setWalletBusy(true);
    try {
      setWallet(await (await import("@/lib/wallet")).connectWallet());
    } catch {
      notify("No wallet connected. You can keep using the test account.");
    } finally {
      setWalletBusy(false);
    }
  }

  return (
    <>
      <AccountCard
        status={wallet ? "ready" : account.status}
        step={account.step}
        error={account.error}
        address={address}
        balances={own}
        wallet={!!wallet}
        walletBusy={walletBusy || signing}
        onRetry={() => setUp(config)}
        onReset={() => account.reset(config)}
        onWallet={toggleWallet}
      />
      <div className="vaults">
        {DEMO_VAULTS.map(({ id, title, note }) => (
          <VaultCard
            key={id}
            id={`vault-${id}`}
            suggested={id === suggested}
            next={nextStep(id, account.outcomes, config.contracts.real.contractId)}
            title={title}
            note={note}
            balance={balances.data?.[id] ?? null}
            disabled={!ready || signing}
            busy={signing && deposit?.vault === id}
            error={errors[id]}
            onDeposit={() => inspect(id)}
          />
        ))}
      </div>
      <section className="happened">
        <h2>What just happened</h2>
        {account.log.length === 0 ? (
          <div className="pm-list"><p className="pm-empty">Nothing yet. Deposit into the copycat to see the check.</p></div>
        ) : (
          <ul className="pm-list" aria-live="polite">
            {account.log.map(({ id, message: text, txHash }) => (
              <li key={id}>
                {text}
                {txHash && (
                  <a href={txUrl(txHash)} target="_blank" rel="noreferrer" aria-label="View transaction on Stellar Expert">
                    {shortId(txHash)} ↗
                  </a>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      {deposit && (
        <GuardModal
          state={deposit.guard}
          acknowledged={acknowledged}
          signing={signing}
          onAcknowledge={setAcknowledged}
          onSign={sign}
          onCancel={close}
          onRetry={() => inspect(deposit.vault)}
        />
      )}
    </>
  );
}

export default function DemoPage() {
  const config = useDemoConfig();
  return (
    <main className="wrap demo">
      <div className="demo-head">
        <h1>Try the before-you-sign check</h1>
        <p>Start with the copycat. Press Deposit and Proofmark checks the transaction before anything is signed.</p>
      </div>
      {config.data ? (config.data.tokenIssuer && config.data.contracts.real.contractId && config.data.contracts.copycat.contractId ? <Demo config={config.data} /> : (
        <Message level="h2" title="The demo isn't set up on this server." action={<ButtonLink variant="primary" href="/search">Search for a contract</ButtonLink>}>
          It needs a testnet key that can send Demo USDC. The README says how to add one. Everything else works without it.
        </Message>
      )) : config.isError ? (
        <Message level="h2" title="The demo didn't load." action={<Button variant="primary" onClick={() => config.refetch()}>Retry</Button>}>
          We couldn&apos;t reach Proofmark. Try again in a minute.
        </Message>
      ) : (
        <div className="account"><p role="status">Opening the demo…</p><WaitNote /></div>
      )}
    </main>
  );
}
