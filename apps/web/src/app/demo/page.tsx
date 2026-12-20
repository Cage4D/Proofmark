"use client";

import "./demo.css";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { inspectTransaction } from "@proofmark/guard";
import type { DemoConfig, GuardResult } from "@proofmark/shared";
import { Button } from "@/components/Button";
import { GuardModal, type GuardState } from "@/components/GuardDialog";
import { Message } from "@/components/Message";
import { notify } from "@/components/Toast";
import { AccountCard } from "@/components/demo/AccountCard";
import { VaultCard } from "@/components/demo/VaultCard";
import { api } from "@/lib/api";
import { buildDeposit, readBalances, readVaultBalance, signLocally, submit } from "@/lib/demo";
import { useDemoStore } from "@/lib/demoStore";
import { API_BASE, txUrl } from "@/lib/links";
import { shortId } from "@/lib/format";
import { useDemoConfig } from "@/lib/queries";

type Vault = "real" | "copycat";

const VAULTS: { id: Vault; title: string; note?: string }[] = [
  { id: "copycat", title: "Orbit Vault (copycat, for the demo)", note: "Same app, different contract code." },
  { id: "real", title: "Orbit Vault" },
];

type Deposit = { vault: Vault; guard: GuardState; xdr?: string; inspectionId?: string };

function guardState(result: GuardResult, config: DemoConfig): GuardState {
  const names = new Map([
    [config.contracts.real.contractId, "Orbit Vault"],
    [config.contracts.copycat.contractId, "Orbit Vault (copycat, for the demo)"],
    [config.contracts.usdc.contractId, "Demo USDC"],
  ]);
  return {
    status: "ready",
    decision: result.decision,
    summary: result.summary,
    contracts: result.contracts.map((c) => ({ ...c, name: names.get(c.contractId) ?? "Unnamed contract" })),
  };
}

/** Errors we raise are already plain. Anything the browser or the Stellar SDK throws is not, so it gets our words. */
function message(error: unknown) {
  if (error instanceof TypeError || !(error instanceof Error) || !error.message || (error as { isAxiosError?: boolean }).isAxiosError) {
    return "Stellar testnet isn't answering right now. Try again in a minute.";
  }
  return error.message;
}

function Demo({ config }: { config: DemoConfig }) {
  const account = useDemoStore();
  const queryClient = useQueryClient();
  const [wallet, setWallet] = useState<string | null>(null);
  const [walletBusy, setWalletBusy] = useState(false);
  const [deposit, setDeposit] = useState<Deposit | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [signing, setSigning] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<Vault, string>>>({});
  // Closing the Guard (or retrying) makes any answer still on its way stale.
  const attempt = useRef(0);

  const { setUp } = account;
  useEffect(() => { void setUp(config); }, [setUp, config]);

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

  async function inspect(vault: Vault) {
    if (!address) return;
    const mine = ++attempt.current;
    setAcknowledged(false);
    setErrors({});
    setDeposit({ vault, guard: { status: "checking" } });
    try {
      const xdr = await buildDeposit(config, config.contracts[vault].contractId, address);
      const result = await inspectTransaction(xdr, { network: "testnet", apiBase: API_BASE, sourceAccount: address, demoLabel: vault });
      if (mine === attempt.current) setDeposit({ vault, xdr, inspectionId: result.inspectionId, guard: guardState(result, config) });
    } catch (error) {
      if (mine === attempt.current) setDeposit({ vault, guard: { status: "failed", message: message(error) } });
    }
  }

  function close() {
    attempt.current++;
    if (deposit?.guard.status === "ready") {
      notify("Not signed. Nothing left your account.");
      account.addLog(`Not signed: deposit into ${VAULTS.find((v) => v.id === deposit.vault)!.title}`);
    }
    setDeposit(null);
  }

  async function sign() {
    if (!deposit?.xdr || deposit.guard.status !== "ready" || deposit.guard.decision === "BLOCK") return;
    if (deposit.guard.decision === "WARN" && !acknowledged) return;
    const { vault, xdr, inspectionId } = deposit;
    const { title } = VAULTS.find((v) => v.id === vault)!;
    setSigning(true);
    try {
      const signed = wallet ? await (await import("@/lib/wallet")).signWithWallet(xdr, wallet) : signLocally(xdr, account.secret!);
      const { hash, confirmed } = await submit(config, signed);
      if (confirmed) {
        notify("Deposited 10 USDC", hash);
        account.addLog(`Deposited 10 USDC into ${title}`, hash);
      } else {
        notify("Sent, but testnet hasn't confirmed it yet.", hash);
        account.addLog(`Sent 10 USDC to ${title}, not confirmed yet`, hash);
      }
      // Only the activity feed needs this, so a failure must not look like a failed deposit.
      if (inspectionId) api.markGuardSubmitted(inspectionId, hash).catch(() => {});
    } catch (error) {
      setErrors({ [vault]: message(error) });
      account.addLog(`Deposit into ${title} didn't go through`);
    } finally {
      setSigning(false);
      setDeposit(null);
      void queryClient.invalidateQueries({ queryKey: ["demo-balances"] });
    }
  }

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
        {VAULTS.map(({ id, title, note }) => (
          <VaultCard
            key={id}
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
          <div className="pm-list"><p className="pm-empty">Nothing yet. Deposit into either vault to see the check.</p></div>
        ) : (
          <ul className="pm-list" aria-live="polite">
            {account.log.map(({ id, message: text, txHash }) => (
              <li key={id}>
                {text}
                {txHash && <a href={txUrl(txHash)} target="_blank" rel="noreferrer" aria-label="View transaction on Stellar Expert">{shortId(txHash)} ↗</a>}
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
        <p>Both vaults ask for the same deposit. Pick one and see what Proofmark tells you before anything is signed.</p>
      </div>
      {config.data ? <Demo config={config.data} /> : config.isError ? (
        <Message level="h2" title="The demo didn't load." action={<Button variant="primary" onClick={() => config.refetch()}>Retry</Button>}>
          We couldn&apos;t reach Proofmark. Try again in a minute.
        </Message>
      ) : (
        <div className="account" role="status">Opening the demo…</div>
      )}
    </main>
  );
}
