import { CheckCircle, CircleNotch, WarningCircle } from "@phosphor-icons/react";

export function AccountCard({
  status,
  address,
  usdc,
  xlm,
  step,
}: {
  status: "setting-up" | "ready" | "failed";
  address?: string;
  usdc?: string;
  xlm?: string;
  step?: string;
}) {
  return (
    <div className="card" style={{ padding: "var(--space-6)", display: "grid", gap: "var(--space-4)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: "var(--space-3)", alignItems: "center", flexWrap: "wrap" }}>
        <p style={{ fontWeight: "var(--weight-medium)" }}>Test account</p>
        <span style={{ fontSize: "var(--text-sm)", color: status === "ready" ? "var(--color-verified)" : status === "failed" ? "var(--color-danger)" : "var(--color-info)" }}>
          {status === "setting-up" ? "Setting up" : status === "ready" ? "Ready" : "Setup failed"}
        </span>
      </div>
      {status === "setting-up" && (
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)", color: "var(--color-text-muted)", fontSize: "var(--text-sm)" }}>
          <CircleNotch size={16} aria-hidden="true" />
          <span>{step ?? "Creating a testnet account…"}</span>
        </div>
      )}
      {status === "failed" && (
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)", color: "var(--color-danger)", fontSize: "var(--text-sm)" }}>
          <WarningCircle size={16} aria-hidden="true" />
          <span>We couldn't set up your test account ({step ?? "getting test XLM"}).</span>
        </div>
      )}
      <div style={{ display: "grid", gap: "var(--space-2)", fontSize: "var(--text-sm)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: "var(--space-3)" }}><span className="muted">Address</span><span className="mono">{address ?? "G…pending"}</span></div>
        <div style={{ display: "flex", justifyContent: "space-between", gap: "var(--space-3)" }}><span className="muted">Demo USDC</span><span className="mono">{usdc ?? "—"}</span></div>
        <div style={{ display: "flex", justifyContent: "space-between", gap: "var(--space-3)" }}><span className="muted">XLM</span><span className="mono">{xlm ?? "—"}</span></div>
      </div>
      {status === "ready" && (
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", color: "var(--color-verified)", fontSize: "var(--text-sm)" }}>
          <CheckCircle size={16} aria-hidden="true" /> <span>Account funded and ready.</span>
        </div>
      )}
    </div>
  );
}

export function VaultCard({
  title,
  note,
  vaultBalance,
  busy,
  disabled,
  onDeposit,
}: {
  title: string;
  note?: string;
  vaultBalance: string;
  busy?: boolean;
  disabled?: boolean;
  onDeposit?: () => void;
}) {
  return (
    <div className="card" style={{ padding: "var(--space-6)", display: "grid", gap: "var(--space-5)" }}>
      <div style={{ display: "grid", gap: "6px" }}>
        <p style={{ fontWeight: "var(--weight-medium)", fontSize: "var(--text-md)", lineHeight: "var(--leading-snug)" }}>{title}</p>
        {note && <p style={{ color: "var(--color-text-muted)", fontSize: "var(--text-sm)" }}>{note}</p>}
      </div>
      <div style={{ display: "grid", gap: "4px" }}>
        <span style={{ color: "var(--color-text-muted)", fontSize: "var(--text-sm)" }}>Your balance in this vault</span>
        <span className="mono" style={{ fontSize: "var(--text-xl)", lineHeight: "var(--leading-tight)" }}>{vaultBalance}</span>
      </div>
      <button type="button" className="btn btn-primary" disabled={disabled || busy} aria-label={`Deposit 10 USDC into ${title}`} onClick={onDeposit}>
        {busy ? "Sending…" : "Deposit 10 USDC"}
      </button>
    </div>
  );
}
