import { VerdictPill, type VerdictLevel } from "./VerdictPill";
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
        <VerdictPill level={contract.level} label={contract.label} />
      </div>
      <p style={{ color: "var(--color-text-muted)", fontSize: "var(--text-sm)" }}>{contract.reason}</p>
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
}: {
  state: "inspecting" | "ready" | "failed";
  decision?: "OK" | "WARN" | "BLOCK";
  summary?: string;
  contracts?: GuardContract[];
  error?: string;
  checkboxChecked?: boolean;
}) {
  return (
    <div
      role="dialog"
      aria-label="Before you sign"
      aria-modal="true"
      className="card"
      style={{ maxWidth: 640, background: "var(--color-surface)", border: "1px solid var(--color-border-strong)", padding: 0, overflow: "hidden" }}
    >
      <div style={{ padding: "var(--space-6)", display: "grid", gap: "var(--space-5)" }}>
        <div style={{ display: "grid", gap: "var(--space-2)" }}>
          <p style={{ fontSize: "var(--text-lg)", fontWeight: "var(--weight-medium)", lineHeight: "var(--leading-tight)" }}>Before you sign</p>
          {summary && <p style={{ color: "var(--color-text-muted)", fontSize: "var(--text-sm)" }}>{summary}</p>}
        </div>

        {state === "inspecting" && (
          <div style={{ display: "grid", gap: "var(--space-3)" }}>
            <p style={{ color: "var(--color-text-muted)", fontSize: "var(--text-sm)" }}>Checking the contracts in this transaction…</p>
            <Skeleton lines={4} />
          </div>
        )}

        {state === "failed" && (
          <div style={{ display: "grid", gap: "var(--space-3)" }}>
            <div style={{ display: "flex", gap: "var(--space-2)", alignItems: "flex-start", color: "var(--color-danger)" }}>
              <WarningCircle size={18} aria-hidden="true" style={{ marginTop: 2 }} />
              <p style={{ color: "var(--color-text)", fontSize: "var(--text-sm)" }}>We couldn't check this transaction: {error ?? "Unknown error"}</p>
            </div>
            <div style={{ display: "flex", gap: "var(--space-3)", flexWrap: "wrap" }}>
              <button type="button" className="btn btn-secondary">Try again</button>
              <button type="button" className="btn btn-ghost">Cancel</button>
            </div>
          </div>
        )}

        {state === "ready" && contracts && (
          <div>
            {contracts.map((c) => <GuardContractRow key={c.contractId} contract={c} />)}
          </div>
        )}

        {state === "ready" && decision === "WARN" && (
          <label style={{ display: "flex", gap: "var(--space-3)", alignItems: "flex-start", fontSize: "var(--text-sm)", color: "var(--color-text-muted)" }}>
            <input type="checkbox" checked={checkboxChecked} readOnly style={{ marginTop: 3, accentColor: "var(--color-accent)" }} />
            <span>I understand {contracts?.filter((c) => c.level === "NONE").length ?? 1} contract(s) here have no build proof.</span>
          </label>
        )}

        {state === "ready" && decision === "BLOCK" && (
          <p style={{ color: "var(--color-danger)", fontSize: "var(--text-sm)" }}>This contract's code does not match its published source.</p>
        )}
      </div>

      {state === "ready" && (
        <div style={{ padding: "16px 24px", borderTop: "1px solid var(--color-border)", display: "flex", justifyContent: "space-between", gap: "var(--space-3)", alignItems: "center", flexWrap: "wrap" }}>
          <a href="/how" style={{ fontSize: "var(--text-sm)", color: "var(--color-text-muted)" }}>How Proofmark checks this</a>
          <div style={{ display: "flex", gap: "var(--space-3)", flexWrap: "wrap" }}>
            {decision === "OK" && <button type="button" className="btn btn-ghost">Cancel</button>}
            {decision === "OK" && <button type="button" className="btn btn-primary">Continue to sign</button>}
            {decision === "WARN" && <button type="button" className="btn btn-secondary">Don't sign</button>}
            {decision === "WARN" && <button type="button" className="btn btn-ghost" disabled={!checkboxChecked}>Sign anyway</button>}
            {decision === "BLOCK" && <button type="button" className="btn btn-primary">Don't sign</button>}
          </div>
        </div>
      )}
    </div>
  );
}
