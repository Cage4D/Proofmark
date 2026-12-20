import type { Level as VerdictLevel } from "@proofmark/shared";
import { VerdictPill } from "./VerdictPill";

export function VerdictBanner({
  level,
  label,
  reason,
  checking,
}: {
  level: VerdictLevel;
  label?: string;
  reason: string;
  checking?: boolean;
}) {
  const tone: Record<VerdictLevel, string> = {
    MATCHED: "var(--color-verified)",
    ATTESTED: "var(--color-attested)",
    BUILT_IN: "var(--color-builtin)",
    NONE: "var(--color-warning)",
    MISMATCH: "var(--color-danger)",
  };
  return (
    <div
      aria-live="polite"
      style={{
        border: "1px solid var(--color-border-strong)",
        borderLeft: `4px solid ${tone[level]}`,
        background: "var(--color-surface)",
        borderRadius: "var(--radius-lg)",
        padding: "var(--space-6)",
        display: "grid",
        gap: "var(--space-3)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)", flexWrap: "wrap" }}>
        <VerdictPill verdict={level} />
        {checking && <span style={{ color: "var(--color-text-muted)", fontSize: "var(--text-sm)" }}>Checking this contract…</span>}
      </div>
      <p style={{ color: "var(--color-text)", fontSize: "var(--text-md)", lineHeight: "var(--leading-snug)", maxWidth: "46rem" }}>
        {reason}
      </p>
    </div>
  );
}
