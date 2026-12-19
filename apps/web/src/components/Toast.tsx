import { CheckCircle, WarningCircle, Info } from "@phosphor-icons/react";

export function Toast({ message, tone = "info", txHash }: { message: string; tone?: "success" | "error" | "info"; txHash?: string }) {
  const map = {
    success: { icon: CheckCircle, color: "var(--color-verified)" },
    error: { icon: WarningCircle, color: "var(--color-danger)" },
    info: { icon: Info, color: "var(--color-info)" },
  } as const;
  const c = map[tone];
  const Icon = c.icon;
  return (
    <div role="status" style={{ display: "inline-flex", alignItems: "center", gap: "var(--space-3)", padding: "12px 16px", borderRadius: "var(--radius-md)", border: "1px solid var(--color-border-strong)", background: "var(--color-surface-raised)", color: "var(--color-text)", fontSize: "var(--text-sm)" }}>
      <Icon size={18} weight="fill" color={c.color} aria-hidden="true" />
      <span>{message}</span>
      {txHash && <span className="mono muted">{txHash.slice(0, 8)}…</span>}
    </div>
  );
}
