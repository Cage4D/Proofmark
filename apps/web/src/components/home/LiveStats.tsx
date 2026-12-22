"use client";

import { StatCard } from "../StatCard";
import { useStats } from "@/lib/queries";

/** Real counts from the API. Nothing shows until they arrive: a made-up number here would undo the whole pitch. */
export function LiveStats() {
  const { data } = useStats();
  if (!data || data.codesChecked === 0) return null;
  return (
    <div className="wrap stats">
      <StatCard source="Checked on testnet" value={data.codesWithProof} of={data.codesChecked}>
        <p>contract codes we&apos;ve checked have build proof.</p>
      </StatCard>
      {data.guardChecks24h > 0 && (
        <StatCard source="Guard, last 24 hours" value={data.guardChecks24h}>
          <p>transactions checked before signing. {data.guardFlagged24h} flagged.</p>
        </StatCard>
      )}
    </div>
  );
}
