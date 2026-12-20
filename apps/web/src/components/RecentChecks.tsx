import Link from "next/link";
import type { ActivityItem } from "@proofmark/shared";
import { Button } from "./Button";
import { Pill, VerdictPill } from "./VerdictPill";
import { plural, shortId, timeAgo } from "@/lib/format";
import { txUrl } from "@/lib/links";

function Outcome({ item }: { item: ActivityItem }) {
  if (item.type === "check") return item.level ? <VerdictPill verdict={item.level} short={item.level === "NONE"} /> : null;
  // "Signed" is only true once a transaction hash came back.
  if (item.decision === "OK") return item.txHash ? <VerdictPill guard="allow" /> : <Pill tone="verified">All verified</Pill>;
  if (item.decision === "BLOCK") return <VerdictPill verdict="MISMATCH" />;
  return item.txHash ? <Pill tone="unverified">Signed: not verified</Pill> : <VerdictPill guard="stop" />;
}

function CheckRow({ item }: { item: ActivityItem }) {
  const id = item.contractId;
  const name = item.type === "guard" ? "Guard: before-you-sign check" : item.displayName || (id ? shortId(id) : "Contract");
  const detail = item.type === "guard"
    ? plural(item.contractCount ?? 0, "contract")
    : item.displayName && id ? shortId(id) : "no Registry name";
  return (
    <li className="pm-li">
      <time className="pm-li__t" dateTime={item.at} title={new Date(item.at).toLocaleString()}>{timeAgo(item.at)}</time>
      <span className="pm-li__n">
        {id ? <Link href={`/c/${item.network ?? "testnet"}/${id}`}>{name}</Link> : name}
        <small>{detail}</small>
      </span>
      <span><Outcome item={item} /></span>
      {item.txHash
        ? <a className="pm-li__tx" href={txUrl(item.txHash)} target="_blank" rel="noreferrer" aria-label="View transaction on Stellar Expert">{shortId(item.txHash)} ↗</a>
        : <span className="pm-li__tx" aria-hidden="true">—</span>}
    </li>
  );
}

export function RecentChecks({ items, loading, error, onRetry }: {
  items?: ActivityItem[];
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;
}) {
  if (loading) {
    return (
      <div className="pm-list" role="status">
        <span className="sr-only">Loading recent checks</span>
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="pm-li" aria-hidden="true"><i className="sk" /><i className="sk sk--name" /><i className="sk sk--pill" /><i className="sk" /></div>
        ))}
      </div>
    );
  }
  if (error) {
    return (
      <div className="pm-list">
        <div className="pm-empty list-error" role="alert">Recent checks didn&apos;t load. <Button small onClick={onRetry}>Retry</Button></div>
      </div>
    );
  }
  if (!items?.length) {
    return <div className="pm-list"><p className="pm-empty">No checks yet. Try one of the examples above.</p></div>;
  }
  return <ul className="pm-list">{items.map((item, i) => <CheckRow key={`${item.at}-${i}`} item={item} />)}</ul>;
}
