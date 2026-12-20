"use client";

import type { Level as VerdictLevel } from "@proofmark/shared";
import { useEffect, useRef } from "react";
import Link from "next/link";
import { VerdictPill } from "./VerdictPill";
import { Skeleton } from "./States";
import { WarningCircle } from "@phosphor-icons/react";

export type GuardContract = {
  contractId: string;
  name?: string | null;
  demoLabel?: string | null;
  level: VerdictLevel;
  label: string;
  reason: string;
  isBuiltIn?: boolean;
};

export function GuardContractRow({ contract }: { contract: GuardContract }) {
  const name = contract.demoLabel ?? contract.name ?? "Contract";
  const short = `${contract.contractId.slice(0, 6)}…${contract.contractId.slice(-4)}`;
  return (
    <div style={{ display: "grid", gap: "var(--space-2)", padding: "var(--space-4) 0", borderBottom: "1px solid var(--color-border)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: "var(--space-3)", alignItems: "flex-start", flexWrap: "wrap" }}>
        <div style={{ display: "grid", gap: "2px" }}>
          <span style={{ fontWeight: "var(--weight-medium)", fontSize: "var(--text-sm)" }}>{name}</span>
          <span className="mono muted" style={{ fontSize: "var(--text-xs)" }}>{short}</span>
        </div>
        <VerdictPill verdict={contract.level} />
      </div>
      <p style={{ color: "var(--color-text-muted)", fontSize: "var(--text-sm)", margin: 0 }}>{contract.reason}</p>
    </div>
  );
}

export function GuardPanel({
  state,
  decision,
  summary,
  contracts,
  error,
  checkboxChecked,
  onClose,
  onRetry,
  onContinue,
  onToggleWarn,
}: {
  state: "inspecting" | "ready" | "failed";
  decision?: "OK" | "WARN" | "BLOCK";
  summary?: string;
  contracts?: GuardContract[];
  error?: string;
  checkboxChecked?: boolean;
  onClose?: () => void;
  onRetry?: () => void;
  onContinue?: () => void;
  onToggleWarn?: () => void;
}) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const primaryRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    primaryRef.current?.focus();
  }, [state, decision]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") { e.preventDefault(); onClose?.(); }
      if (e.key === "Tab" && panelRef.current) {
        const focusable = panelRef.current.querySelectorAll<HTMLElement>('button,[href],input,[tabindex]:not([tabindex="-1"])');
        const items = Array.from(focusable).filter((el) => !el.hasAttribute("disabled"));
        if (items.length === 0) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const sorted = [...(contracts ?? [])].sort((a, b) => Number(Boolean(a.isBuiltIn)) - Number(Boolean(b.isBuiltIn)));

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label="Before you sign"
      aria-modal="true"
      className="card guard-sheet"
      style={{ width: "min(640px, 100%)", background: "var(--color-surface)", border: "1px solid var(--color-border-strong)", padding: 0, overflow: "hidden" }}
    >
      <div style={{ padding: "var(--space-6)", display: "grid", gap: "var(--space-5)" }}>
        <div style={{ display: "grid", gap: "var(--space-2)" }}>
          <p style={{ fontSize: "var(--text-lg)", fontWeight: "var(--weight-medium)", lineHeight: "var(--leading-tight)", margin: 0 }}>Before you sign</p>
          {summary && <p style={{ color: "var(--color-text-muted)", fontSize: "var(--text-sm)", margin: 0 }}>{summary}</p>}
        </div>

        {state === "inspecting" && (
          <div style={{ display: "grid", gap: "var(--space-3)" }}>
            <p style={{ color: "var(--color-text-muted)", fontSize: "var(--text-sm)", margin: 0 }}>Checking the contracts in this transaction…</p>
            <Skeleton lines={4} />
          </div>
        )}

        {state === "failed" && (
          <div style={{ display: "grid", gap: "var(--space-3)" }}>
            <div style={{ display: "flex", gap: "var(--space-2)", alignItems: "flex-start", color: "var(--color-danger)" }}>
              <WarningCircle size={18} aria-hidden="true" style={{ marginTop: 2 }} />
              <p style={{ color: "var(--color-text)", fontSize: "var(--text-sm)", margin: 0 }}>We couldn&apos;t check this transaction: {error ?? "Unknown error"}</p>
            </div>
            <div style={{ display: "flex", gap: "var(--space-3)", flexWrap: "wrap" }}>
              <button type="button" className="btn btn-secondary" onClick={onRetry}>Try again</button>
              <button type="button" className="btn btn-ghost" onClick={onClose} ref={primaryRef}>Cancel</button>
            </div>
          </div>
        )}

        {state === "ready" && sorted.length > 0 && (
          <div>{sorted.map((c) => <GuardContractRow key={c.contractId} contract={c} />)}</div>
        )}

        {state === "ready" && decision === "WARN" && (
          <label style={{ display: "flex", gap: "var(--space-3)", alignItems: "flex-start", fontSize: "var(--text-sm)", color: "var(--color-text-muted)" }}>
            <input type="checkbox" checked={!!checkboxChecked} onChange={onToggleWarn} style={{ marginTop: 3, accentColor: "var(--color-accent)" }} />
            <span>I understand {(contracts ?? []).filter((c) => c.level === "NONE").length} contract{(contracts ?? []).filter((c) => c.level === "NONE").length === 1 ? "" : "s"} in this transaction { (contracts ?? []).filter((c) => c.level === "NONE").length === 1 ? "has" : "have"} no build proof.</span>
          </label>
        )}

        {state === "ready" && decision === "BLOCK" && (
          <p style={{ color: "var(--color-danger)", fontSize: "var(--text-sm)", margin: 0 }}>This contract&apos;s code does not match its published source.</p>
        )}
      </div>

      {state === "ready" && (
        <div style={{ padding: "16px 24px", borderTop: "1px solid var(--color-border)", display: "flex", justifyContent: "space-between", gap: "var(--space-3)", alignItems: "center", flexWrap: "wrap" }}>
          <Link href="/how" style={{ fontSize: "var(--text-sm)", color: "var(--color-text-muted)" }}>How Proofmark checks this</Link>
          <div style={{ display: "flex", gap: "var(--space-3)", flexWrap: "wrap" }}>
            {decision === "OK" && <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>}
            {decision === "OK" && <button type="button" className="btn btn-primary" onClick={onContinue} ref={primaryRef}>Continue to sign</button>}
            {decision === "WARN" && <button type="button" className="btn btn-primary" onClick={onClose} ref={primaryRef}>Don&apos;t sign</button>}
            {decision === "WARN" && <button type="button" className="btn btn-ghost" disabled={!checkboxChecked} onClick={onContinue}>Sign anyway</button>}
            {decision === "BLOCK" && <button type="button" className="btn btn-primary" onClick={onClose} ref={primaryRef}>Don&apos;t sign</button>}
          </div>
        </div>
      )}
    </div>
  );
}
