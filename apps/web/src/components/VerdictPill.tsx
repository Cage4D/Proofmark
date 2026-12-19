import { CheckCircle, ShieldCheck, Cube, Question, WarningOctagon } from "@phosphor-icons/react";

export type VerdictLevel = "MATCHED" | "ATTESTED" | "BUILT_IN" | "NONE" | "MISMATCH";

const config: Record<VerdictLevel, { icon: typeof CheckCircle; color: string; bg: string; border: string; label: string }> = {
  MATCHED:  { icon: CheckCircle,    color: "var(--color-verified)", bg: "var(--color-verified-bg)", border: "var(--color-verified)", label: "Verified: rebuilt and matched" },
  ATTESTED: { icon: ShieldCheck,    color: "var(--color-attested)", bg: "var(--color-attested-bg)", border: "var(--color-attested)", label: "Verified: built by GitHub" },
  BUILT_IN: { icon: Cube,           color: "var(--color-builtin)",  bg: "var(--color-builtin-bg)",  border: "var(--color-border-strong)", label: "Built into Stellar" },
  NONE:     { icon: Question,       color: "var(--color-warning)",  bg: "var(--color-warning-bg)",  border: "var(--color-warning)", label: "Not verified" },
  MISMATCH: { icon: WarningOctagon, color: "var(--color-danger)",   bg: "var(--color-danger-bg)",   border: "var(--color-danger)", label: "Does not match its source" },
};

export function VerdictPill({ level, label }: { level: VerdictLevel; label?: string }) {
  const c = config[level];
  const Icon = c.icon;
  const dashed = level === "NONE";
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "6px",
        padding: "6px 12px",
        borderRadius: "var(--radius-pill)",
        border: `1px ${dashed ? "dashed" : "solid"} ${c.border}`,
        background: c.bg,
        color: c.color,
        fontSize: "var(--text-sm)",
        lineHeight: 1.2,
        fontWeight: "var(--weight-medium)",
        whiteSpace: "nowrap",
      }}
    >
      <Icon size={15} weight="bold" aria-hidden="true" />
      <span>{label ?? c.label}</span>
    </span>
  );
}
