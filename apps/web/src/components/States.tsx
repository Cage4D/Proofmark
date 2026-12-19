import { WarningCircle, ArrowClockwise } from "@phosphor-icons/react";

export function Skeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div aria-hidden="true" style={{ display: "grid", gap: "var(--space-3)" }}>
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} style={{ height: 14, borderRadius: 6, background: "var(--color-border)", width: i === lines - 1 ? "60%" : "100%" }} />
      ))}
    </div>
  );
}

export function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="card" style={{ padding: "var(--space-7)", display: "grid", gap: "var(--space-2)" }}>
      <p style={{ fontWeight: "var(--weight-medium)" }}>{title}</p>
      <p style={{ color: "var(--color-text-muted)", fontSize: "var(--text-sm)" }}>{body}</p>
    </div>
  );
}

export function ErrorState({ title, body, onRetry }: { title: string; body: string; onRetry?: () => void }) {
  return (
    <div className="card" style={{ padding: "var(--space-7)", display: "grid", gap: "var(--space-3)", borderColor: "oklch(0.72 0.17 25 / 0.25)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", color: "var(--color-danger)" }}>
        <WarningCircle size={18} aria-hidden="true" />
        <p style={{ fontWeight: "var(--weight-medium)", color: "var(--color-text)" }}>{title}</p>
      </div>
      <p style={{ color: "var(--color-text-muted)", fontSize: "var(--text-sm)" }}>{body}</p>
      {onRetry && (
        <div>
          <button type="button" className="btn btn-secondary" onClick={onRetry}>
            <ArrowClockwise size={16} aria-hidden="true" /> Retry
          </button>
        </div>
      )}
    </div>
  );
}
