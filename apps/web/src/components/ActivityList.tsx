import type { Level as VerdictLevel } from "@proofmark/shared";
import Link from "next/link";
import { VerdictPill } from "./VerdictPill";
import { Skeleton, EmptyState, ErrorState } from "./States";
import { TxLink } from "./TxLink";
import type { ActivityItem } from "@proofmark/shared";

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.max(0, Math.floor(diff / 60000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function shortId(id: string) {
  if (id.length <= 14) return id;
  return `${id.slice(0, 6)}…${id.slice(-4)}`;
}

function decisionText(decision: "OK" | "WARN" | "BLOCK") {
  const map = { OK: { text: "OK", color: "var(--color-verified)" }, WARN: { text: "Warning", color: "var(--color-warning)" }, BLOCK: { text: "Blocked", color: "var(--color-danger)" } } as const;
  return map[decision];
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
  if (error) return <ErrorState title="Recent checks didn't load." body="Recent activity could not be loaded." onRetry={onRetry} />;
  if (!items || items.length === 0) return <EmptyState title="No checks yet" body="No checks yet. Try an example above." />;

  return (
    <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: "1px", background: "var(--color-border)", border: "1px solid var(--color-border)", borderRadius: "var(--radius-lg)", overflow: "hidden" }}>
      {items.map((item, i) => {
        const name = item.displayName || (item.contractId ? shortId(item.contractId) : "Contract");
        const href = item.type === "check" && item.contractId ? `/c/${item.network ?? "testnet"}/${item.contractId}` : null;
        const row = (
          <div style={{ background: "var(--color-surface)", padding: "14px 18px", display: "flex", justifyContent: "space-between", gap: "var(--space-4)", alignItems: "center", flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "var(--space-4)", flexWrap: "wrap" }}>
              <span style={{ color: "var(--color-text-muted)", fontSize: "var(--text-sm)", minWidth: 72 }}>{timeAgo(item.at)}</span>
              {item.type === "check" ? (
                <>
                  <span style={{ fontSize: "var(--text-sm)", color: "var(--color-text)" }}>{name}</span>
                  {item.level && <VerdictPill verdict={item.level as VerdictLevel} />}
                </>
              ) : (
                <>
                  <span style={{ fontSize: "var(--text-sm)" }}>Guard check · {item.contractCount ?? 0} contracts</span>
                  {item.decision && <span style={{ color: decisionText(item.decision).color, fontSize: "var(--text-sm)", fontWeight: "var(--weight-medium)" }}>{decisionText(item.decision).text}</span>}
                  {item.txHash && <TxLink hash={item.txHash} />}
                </>
              )}
            </div>
            <span style={{ color: "var(--color-text-muted)", fontSize: "var(--text-xs)" }}>{item.type === "check" ? "Contract check" : "Before-you-sign check"}</span>
          </div>
        );
        return (
          <li key={`${item.type}-${item.at}-${i}`}>
            {href ? <Link href={href} style={{ textDecoration: "none", color: "inherit", display: "block" }}>{row}</Link> : row}
          </li>
        );
      })}
    </ul>
  );
}
