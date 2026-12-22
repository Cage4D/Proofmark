"use client";

import { ProductCard, UiRow } from "../ProductCard";
import { Outcome } from "../RecentChecks";
import { shortId } from "@/lib/format";
import { useActivity } from "@/lib/queries";

const ROWS = 6;

/** The hero's Recent checks card. The same live rows as the list further down, never made-up ones. */
export function StripChecks() {
  // Same request as the full list, so the two always agree.
  const { data, isPending } = useActivity(10);
  return (
    <ProductCard title="Recent checks." text="The latest lookups and Guard decisions on testnet." href="/#checks">
      {isPending && Array.from({ length: ROWS }, (_, i) => <UiRow key={i} label={<i className="sk sk--row" />}><i className="sk sk--tag" /></UiRow>)}
      {!isPending && !data && <p>Recent checks didn&apos;t load.</p>}
      {data?.length === 0 && <p>No checks yet.</p>}
      {data?.slice(0, ROWS).map((item, i) => {
        const id = item.contractId;
        const name = item.type === "guard" ? "Guard" : item.displayName || (id ? shortId(id) : "Contract");
        return <UiRow key={`${item.at} ${i}`} label={<span className="strip-name">{name}</span>}><Outcome item={item} short /></UiRow>;
      })}
    </ProductCard>
  );
}
