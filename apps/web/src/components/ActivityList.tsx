import { VerdictPill, type VerdictLevel } from "./VerdictPill";
import { Skeleton, EmptyState, ErrorState } from "./States";
import { TxLink } from "./TxLink";

export type ActivityItem =
  | { type: "check"; at: string; name: string; level: VerdictLevel; label: string }
  | { type: "guard"; at: string; decision: "OK" | "WARN" | "BLOCK"; contractCount: number; txHash?: string | null };

function decisionPill(decision: "OK" | "WARN" | "BLOCK") {
  const map = {
    OK: { text: "OK", color: "var(--color-verified)" },
    WARN: { text: "Warning", color: "var(--color-warning)" },
    BLOCK: { text: "Blocked", color: "var(--color-danger)" },
  } as const;
  const c = map[decision];
  return <span style={{ color: c.color, fontSize: "var(--text-sm)", fontWeight: "var(--weight-medium)" }}>{c.text}</span>;
}

export function ActivityList({
  items,
  loading,
  error,
  onRetry,
}: {
  items?: ActivityItem[];
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;
}) {
  if (loading) return <div className="card" style={{ padding: "var(--space-6)" }}><Skeleton lines={5} /></div>;
  if (error) return <ErrorState title="Recent checks didn't load." body="Something went wrong while loading recent activity." onRetry={onRetry} />;
  if (!items || items.length === 0) return <EmptyState title="No checks yet" body="No checks yet. Try one of the examples above." />;

  return (
    <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: "1px", background: "var(--color-border)", border: "1px solid var(--color-border)", borderRadius: "var(--radius-lg)", overflow: "hidden" }}>
      {items.map((item, i) => (
        <li key={i} style={{ background: "var(--color-surface)", padding: "14px 18px", display: "flex", justifyContent: "space-between", gap: "var(--space-4)", alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-4)", flexWrap: "wrap" }}>
            <span style={{ color: "var(--color-text-muted)", fontSize: "var(--text-sm)", minWidth: 72 }}>{item.at}</span>
            {item.type === "check" ? (
              <>
                <span style={{ fontSize: "var(--text-sm)" }}>{item.name}</span>
                <VerdictPill level={item.level} label={item.label} />
              </>
            ) : (
              <>
                <span style={{ fontSize: "var(--text-sm)" }}>Guard check · {item.contractCount} contracts</span>
                {decisionPill(item.decision)}
                {item.txHash && <TxLink hash={item.txHash} />}
              </>
            )}
          </div>
          <span style={{ color: "var(--color-text-muted)", fontSize: "var(--text-xs)" }}>{item.type === "check" ? "Contract check" : "Before-you-sign check"}</span>
        </li>
      ))}
    </ul>
  );
}
