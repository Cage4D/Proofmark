"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import * as StellarSdk from "@stellar/stellar-sdk";
import { api, ApiError } from "@/lib/api";
import { inspectTransaction } from "@proofmark/guard";
import { useDemoStore, loadStoredKeypair, storeKeypair } from "@/lib/demoStore";
import { connectWallet, signWithWallet } from "@/lib/wallet";
import { AccountCard, VaultCard } from "@/components/DemoCards";
import { GuardPanel, type GuardContract } from "@/components/Guard";
import { Toast } from "@/components/Toast";
import type { GuardResult } from "@proofmark/shared";

const RPC_FALLBACK = "https://soroban-testnet.stellar.org";
const HORIZON_FALLBACK = "https://horizon-testnet.stellar.org";

type VaultKind = "real" | "copycat";

function short(addr?: string) {
  if (!addr) return "G…pending";
  return `${addr.slice(0, 4)}…${addr.slice(-4)}`;
}

function toUsdc(amount: string | number) {
  const n = typeof amount === "number" ? amount : Number(amount);
  if (!Number.isFinite(n)) return "0.00";
  return n.toFixed(2);
}

async function fetchBalances(horizonUrl: string, publicKey: string, usdcCode: string, usdcIssuer: string) {
  const res = await fetch(`${horizonUrl}/accounts/${encodeURIComponent(publicKey)}`);
  if (!res.ok) throw new Error("Could not load account balances.");
  const json = await res.json();
  const balances = (json.balances ?? []) as Array<{ asset_type: string; balance: string; asset_code?: string; asset_issuer?: string }>;
  const native = balances.find((b) => b.asset_type === "native")?.balance ?? "0";
  const usdc = balances.find((b) => b.asset_code === usdcCode && b.asset_issuer === usdcIssuer)?.balance ?? "0";
  return { xlm: toUsdc(native), usdc: toUsdc(usdc) };
}

async function submitSignedTx(rpcUrl: string, signedXdr: string) {
  const server = new StellarSdk.rpc.Server(rpcUrl);
  const tx = StellarSdk.TransactionBuilder.fromXDR(signedXdr, StellarSdk.Networks.TESTNET);
  const res = await server.sendTransaction(tx);
  if (res.status === "ERROR") throw new Error("Transaction was rejected by the network.");
  for (let i = 0; i < 15; i++) {
    await new Promise((r) => setTimeout(r, 1500));
    const s = await server.getTransaction(res.hash);
    if (s.status === "SUCCESS") return res.hash;
    if (s.status === "FAILED") throw new Error("Transaction failed on-chain.");
  }
  return res.hash;
}

export default function DemoPage() {
  const store = useDemoStore();
  const [toast, setToast] = useState<{ message: string; tone: "success" | "error" | "info"; txHash?: string } | null>(null);
  const [guardOpen, setGuardOpen] = useState(false);
  const [guardState, setGuardState] = useState<"inspecting" | "ready" | "failed">("inspecting");
  const [guardResult, setGuardResult] = useState<GuardResult | null>(null);
  const [guardError, setGuardError] = useState<string | null>(null);
  const [warnChecked, setWarnChecked] = useState(false);
  const [pendingKind, setPendingKind] = useState<VaultKind | null>(null);
  const [pendingSignedXdr, setPendingSignedXdr] = useState<string | null>(null);
  const [busyKind, setBusyKind] = useState<VaultKind | null>(null);
  const [lastFocus, setLastFocus] = useState<HTMLElement | null>(null);
  const [mode, setMode] = useState<"throwaway" | "wallet">("throwaway");
  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [walletBusy, setWalletBusy] = useState(false);

  const config = useQuery({ queryKey: ["demo-config"], queryFn: () => api.getDemoConfig(), staleTime: 60_000 });

  const cfg = config.data?.contracts as Record<string, { contractId?: string; name?: string; label?: string }> | undefined;
  const vaultId = cfg?.real?.contractId ?? "";
  const copycatId = cfg?.copycat?.contractId ?? "";
  const raw = (config.data ?? {}) as Record<string, unknown>;
  const rpcUrl = (raw.rpcUrl as string) || RPC_FALLBACK;
  const horizonUrl = (raw.horizonUrl as string) || HORIZON_FALLBACK;
  const explorerBase = (raw.explorerBase as string) || "https://stellar.expert/explorer/testnet";
  const usdcCode = (raw.tokenCode as string) || "USDC";
  const usdcIssuer = (raw.tokenIssuer as string) || "";

  const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:4000";
  const activeAddress = mode === "wallet" ? walletAddress : store.publicKey;
  const canDeposit = mode === "wallet" ? !!walletAddress : store.status === "ready";

  async function refreshBalances(pk: string) {
    if (!usdcIssuer) return;
    try {
      const b = await fetchBalances(horizonUrl, pk, usdcCode, usdcIssuer);
      store.set({ usdcBalance: b.usdc, xlmBalance: b.xlm });
    } catch { /* keep old balances */ }
  }

  async function setup(force = false) {
    if (store.status === "setting-up") return;
    store.set({ status: "setting-up", step: "creating", errorStep: undefined });
    try {
      let kp = force ? null : loadStoredKeypair();
      if (!kp) {
        const pair = StellarSdk.Keypair.random();
        kp = { publicKey: pair.publicKey(), secretKey: pair.secret() };
        storeKeypair(kp);
      }
      store.set({ publicKey: kp.publicKey, secretKey: kp.secretKey, step: "friendbot" });

      try {
        const fb = await fetch(`https://friendbot.stellar.org?addr=${encodeURIComponent(kp.publicKey)}`);
        if (!fb.ok && fb.status !== 400) {
          const acct = await fetch(`${horizonUrl}/accounts/${encodeURIComponent(kp.publicKey)}`);
          if (!acct.ok) throw new Error("Friendbot failed.");
        }
      } catch (e) {
        const acct = await fetch(`${horizonUrl}/accounts/${encodeURIComponent(kp.publicKey)}`).catch(() => null);
        if (!acct || !acct.ok) throw e;
      }

      store.set({ step: "trustline" });
      if (usdcIssuer) {
        const server = new StellarSdk.Horizon.Server(horizonUrl);
        const account = await server.loadAccount(kp.publicKey);
        const hasTrustline = (account.balances as Array<{ asset_code?: string; asset_issuer?: string }>).some(
          (b) => b.asset_code === usdcCode && b.asset_issuer === usdcIssuer,
        );
        if (!hasTrustline) {
          const asset = new StellarSdk.Asset(usdcCode, usdcIssuer);
          const tx = new StellarSdk.TransactionBuilder(account, { fee: "100", networkPassphrase: StellarSdk.Networks.TESTNET })
            .addOperation(StellarSdk.Operation.changeTrust({ asset }))
            .setTimeout(60)
            .build();
          tx.sign(StellarSdk.Keypair.fromSecret(kp.secretKey));
          const submitRes = await server.submitTransaction(tx);
          if (!submitRes.successful) throw new Error("Trustline failed.");
        }
      }

      store.set({ step: "funding" });
      try {
        await api.demoFund(kp.publicKey);
      } catch (e) {
        const err = e as ApiError;
        if (err.status === 429 || err.code === "RATE_LIMITED") {
          await refreshBalances(kp.publicKey);
          const bal = Number(useDemoStore.getState().usdcBalance);
          if (bal >= 10) {
            setToast({ message: "Test funds are limited per hour. Your account already has enough for the demo.", tone: "info" });
          } else {
            throw e;
          }
        } else {
          throw e;
        }
      }

      await refreshBalances(kp.publicKey);
      store.set({ status: "ready", step: "done" });
    } catch (e) {
      const err = e as Error;
      const stepName = ({ creating: "creating a testnet account", friendbot: "getting test XLM", trustline: "adding Demo USDC", funding: "sending you 100 Demo USDC", done: "setup" } as const)[useDemoStore.getState().step];
      store.set({ status: "failed", errorStep: stepName });
      setToast({ message: err.message || "Setup failed.", tone: "error" });
    }
  }

  useEffect(() => {
    if (config.isSuccess && store.status === "idle") { setup(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.isSuccess]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  async function onConnectWallet() {
    setWalletBusy(true);
    try {
      const address = await connectWallet();
      setWalletAddress(address);
      setMode("wallet");
      setToast({ message: "Wallet connected.", tone: "success" });
    } catch (e) {
      const err = e as Error;
      if (err.message !== "Wallet connection closed.") setToast({ message: err.message || "Could not connect wallet.", tone: "error" });
    } finally {
      setWalletBusy(false);
    }
  }

  async function buildDepositXdr(kind: VaultKind, sourcePublicKey: string) {
    const contractId = kind === "real" ? vaultId : copycatId;
    if (!contractId) throw new Error("Demo contract not configured.");
    const server = new StellarSdk.rpc.Server(rpcUrl);
    const account = await server.getAccount(sourcePublicKey);
    const contract = new StellarSdk.Contract(contractId);
    const amount = StellarSdk.nativeToScVal(10_0000000n, { type: "i128" });
    const op = contract.call("deposit", new StellarSdk.Address(sourcePublicKey).toScVal(), amount);
    const tx = new StellarSdk.TransactionBuilder(account, { fee: "100", networkPassphrase: StellarSdk.Networks.TESTNET })
      .addOperation(op)
      .setTimeout(60)
      .build();
    const prepared = await server.prepareTransaction(tx);
    return prepared.toXDR();
  }

  async function onDeposit(kind: VaultKind) {
    if (!canDeposit || busyKind) return;
    const source = activeAddress;
    if (!source) return;
    setLastFocus(document.activeElement as HTMLElement | null);
    setBusyKind(kind);
    setPendingKind(kind);
    setWarnChecked(false);
    setGuardError(null);
    setGuardResult(null);
    setGuardState("inspecting");
    setGuardOpen(true);
    try {
      const unsignedXdr = await buildDepositXdr(kind, source);
      setPendingSignedXdr(unsignedXdr);
      const result = await inspectTransaction(unsignedXdr, {
        network: "testnet",
        apiBase,
        sourceAccount: source,
        demoLabel: kind,
      });
      setGuardResult(result);
      setGuardState("ready");
    } catch (e) {
      const err = e as Error;
      setGuardError(err.message || "We couldn't check this transaction.");
      setGuardState("failed");
    } finally {
      setBusyKind(null);
    }
  }

  async function continueToSign() {
    if (!guardResult || guardState !== "ready" || !pendingSignedXdr) return;
    if (guardResult.decision === "BLOCK") return;
    if (guardResult.decision === "WARN" && !warnChecked) return;
    try {
      setBusyKind(pendingKind);
      let signedXdr: string;
      if (mode === "wallet") {
        if (!walletAddress) throw new Error("Wallet not connected.");
        signedXdr = await signWithWallet(pendingSignedXdr, walletAddress);
      } else {
        if (!store.secretKey) throw new Error("Account not ready.");
        const tx = StellarSdk.TransactionBuilder.fromXDR(pendingSignedXdr, StellarSdk.Networks.TESTNET);
        tx.sign(StellarSdk.Keypair.fromSecret(store.secretKey));
        signedXdr = tx.toXDR();
      }
      const hash = await submitSignedTx(rpcUrl, signedXdr);
      setGuardOpen(false);
      setToast({ message: "Deposited 10 USDC", tone: "success", txHash: hash });
      store.addLog({ message: `Deposited 10 USDC into ${pendingKind === "real" ? "Orbit Vault" : "Orbit Vault (copycat)"}`, txHash: hash });
      api.markGuardSubmitted(guardResult.inspectionId, hash).catch(() => {});
      if (store.publicKey) refreshBalances(store.publicKey);
    } catch (e) {
      const err = e as Error;
      setToast({ message: err.message || "Could not submit transaction.", tone: "error" });
    } finally {
      setBusyKind(null);
      setPendingKind(null);
      setPendingSignedXdr(null);
    }
  }

  function closeGuard() {
    if (guardState === "ready" && guardResult) {
      setToast({ message: "Not signed. Nothing left your account.", tone: "info" });
    }
    setGuardOpen(false);
    setGuardResult(null);
    setGuardError(null);
    setPendingKind(null);
    setPendingSignedXdr(null);
    setWarnChecked(false);
    lastFocus?.focus?.();
  }

  const guardContracts: GuardContract[] = (guardResult?.contracts ?? []).map((c) => ({
    contractId: c.contractId,
    name: (c as { name?: string | null }).name ?? null,
    demoLabel: pendingKind === "copycat" && c.level === "NONE" ? "Orbit Vault (copycat, for the demo)" : pendingKind === "real" && c.level === "MATCHED" ? "Orbit Vault" : undefined,
    level: c.level,
    label: c.label,
    reason: c.reason,
    isBuiltIn: c.isBuiltIn,
  }));

  return (
    <main style={{ maxWidth: "var(--max-width)", margin: "0 auto", padding: "var(--space-10) var(--space-6)" }}>
      <div style={{ display: "grid", gap: "var(--space-6)", maxWidth: 980 }}>
        <div style={{ display: "grid", gap: "var(--space-3)", maxWidth: 720 }}>
          <p style={{ color: "var(--color-accent)", fontSize: "var(--text-sm)", fontWeight: "var(--weight-medium)", letterSpacing: "var(--tracking-wide)", textTransform: "uppercase", margin: 0 }}>Orbit Vault</p>
          <h1 style={{ fontSize: "var(--text-2xl)", margin: 0 }}>Try the before-you-sign check</h1>
          <p style={{ color: "var(--color-text-muted)", margin: 0 }}>Orbit Vault is a demo app on Stellar testnet. Proofmark checks every transaction before you sign it.</p>
        </div>

        <div style={{ display: "flex", gap: "var(--space-3)", flexWrap: "wrap", alignItems: "center" }}>
          {mode === "throwaway" ? (
            <button type="button" className="btn btn-secondary" onClick={onConnectWallet} disabled={walletBusy}>
              {walletBusy ? "Connecting…" : "Use a real wallet instead"}
            </button>
          ) : (
            <button type="button" className="btn btn-ghost" onClick={() => { setMode("throwaway"); setWalletAddress(null); }}>
              Use test account instead
            </button>
          )}
        </div>

        {mode === "wallet" ? (
          <div className="card" style={{ padding: "var(--space-6)", display: "grid", gap: "var(--space-2)" }}>
            <p style={{ fontWeight: "var(--weight-medium)", margin: 0 }}>Connected wallet</p>
            <p className="mono" style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--color-text-muted)" }}>{walletAddress ? short(walletAddress) : "—"}</p>
            <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--color-text-muted)" }}>Deposits will be signed with this wallet.</p>
          </div>
        ) : (
          <>
            <AccountCard
              status={store.status === "ready" ? "ready" : store.status === "failed" ? "failed" : "setting-up"}
              address={store.publicKey ? short(store.publicKey) : undefined}
              usdc={store.status === "ready" ? store.usdcBalance : undefined}
              xlm={store.status === "ready" ? store.xlmBalance : undefined}
              step={store.status === "failed" ? (store.errorStep ?? "setup") : ({ creating: "Creating a testnet account…", friendbot: "Getting test XLM…", trustline: "Adding Demo USDC…", funding: "Sending you 100 Demo USDC…", done: "Ready" } as const)[store.step]}
            />
            <div style={{ display: "flex", gap: "var(--space-3)", flexWrap: "wrap" }}>
              {store.status === "failed" && (
                <button type="button" className="btn btn-secondary" onClick={() => setup(false)}>Try again</button>
              )}
              {store.status !== "idle" && store.status !== "setting-up" && (
                <button type="button" className="btn btn-ghost" onClick={() => { store.reset(); setTimeout(() => setup(true), 0); }}>Reset account</button>
              )}
            </div>
          </>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "var(--space-4)" }}>
          <VaultCard
            title="Orbit Vault"
            vaultBalance={store.vaultBalances[vaultId] ?? "0.00"}
            busy={busyKind === "real"}
            disabled={!canDeposit || !!busyKind || !vaultId}
            onDeposit={() => onDeposit("real")}
          />
          <VaultCard
            title="Orbit Vault (copycat, for the demo)"
            note="Same app, different contract code."
            vaultBalance={store.vaultBalances[copycatId] ?? "0.00"}
            busy={busyKind === "copycat"}
            disabled={!canDeposit || !!busyKind || !copycatId}
            onDeposit={() => onDeposit("copycat")}
          />
        </div>

        <section style={{ display: "grid", gap: "var(--space-3)" }}>
          <h2 style={{ margin: 0, fontSize: "var(--text-md)" }}>What just happened</h2>
          {store.log.length === 0 ? (
            <p style={{ color: "var(--color-text-muted)", fontSize: "var(--text-sm)", margin: 0 }}>No actions yet.</p>
          ) : (
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: "var(--space-2)" }}>
              {store.log.map((item) => (
                <li key={item.id} style={{ fontSize: "var(--text-sm)", color: "var(--color-text-muted)" }}>
                  {item.message}{item.txHash ? <> · <a href={`${explorerBase}/tx/${item.txHash}`} target="_blank" rel="noreferrer noopener" className="mono">{item.txHash.slice(0, 8)}…</a></> : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {guardOpen && (
        <div className="guard-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) closeGuard(); }}>
          <GuardPanel
            state={guardState}
            decision={guardResult?.decision}
            summary={guardResult?.summary}
            contracts={guardContracts}
            error={guardError ?? undefined}
            checkboxChecked={warnChecked}
            onClose={closeGuard}
            onRetry={() => pendingKind && onDeposit(pendingKind)}
            onContinue={continueToSign}
            onToggleWarn={() => setWarnChecked((v) => !v)}
          />
        </div>
      )}

      {toast && <div style={{ position: "fixed", right: 20, bottom: 20, zIndex: 40 }}><Toast message={toast.message} tone={toast.tone} txHash={toast.txHash} /></div>}
    </main>
  );
}
