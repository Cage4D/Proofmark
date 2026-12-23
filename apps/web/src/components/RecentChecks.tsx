"use client";

import { useRef } from "react";
import Link from "next/link";
import type { ActivityItem } from "@proofmark/shared";
import { Button } from "./Button";
import { Pill, VerdictPill } from "./VerdictPill";
import { WaitNote } from "./WaitNote";
import { plural, shortId, timeAgo } from "@/lib/format";
import { txUrl } from "@/lib/links";
import { canMove, gsap, useGSAP } from "@/lib/motion";

const rowId = (item: ActivityItem) => [item.at, item.type, item.contractId, item.txHash].join(" ");

/** Rows that arrive after the first load slide in at their own place. The first load just appears. */
function CheckList({ items }: { items: ActivityItem[] }) {
  const list = useRef<HTMLUListElement>(null);
  const seen = useRef<Set<string>>(null);
  const ids = items.map(rowId);

  useGSAP(() => {
    const fresh = seen.current ? [...list.current!.children].filter((_, i) => !seen.current!.has(ids[i])) : [];
    seen.current = new Set(ids);
    if (!fresh.length || !canMove()) return;
    gsap.from(fresh, { height: 0, paddingBlock: 0, opacity: 0, overflow: "hidden", duration: 0.4, ease: "power3.out", clearProps: "all" });
  }, { dependencies: [ids.join()] });

  return <ul className="pm-list" ref={list}>{items.map((item, i) => <CheckRow key={ids.indexOf(ids[i]) === i ? ids[i] : `${ids[i]} ${i}`} item={item} />)}</ul>;
}

/** `short` is for narrow places, where only the verdict itself fits. */
export function Outcome({ item, short }: { item: ActivityItem; short?: boolean }) {
  if (item.type === "check") return item.level ? <VerdictPill verdict={item.level} short={short || item.level === "NONE"} /> : null;
  if (short) return <Pill tone={item.decision === "OK" ? "verified" : item.decision === "BLOCK" ? "mismatch" : "unverified"}>{item.txHash ? "Signed" : item.decision === "OK" ? "All verified" : "Flagged"}</Pill>;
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
        <small>{item.network === "mainnet" ? `mainnet, ${detail}` : detail}</small>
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
      <div className="pm-list">
        <span className="sr-only" role="status">Loading recent checks</span>
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="pm-li" aria-hidden="true"><i className="sk" /><i className="sk sk--name" /><i className="sk sk--pill" /><i className="sk" /></div>
        ))}
        <WaitNote />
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
  return <CheckList items={items} />;
}
