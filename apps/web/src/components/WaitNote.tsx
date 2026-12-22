"use client";

import { useWaitReason } from "@/lib/serverStatus";

/** Sits beside a loading state. Silent at first, then says why it is taking a while. */
export function WaitNote({ waiting = true }: { waiting?: boolean }) {
  const reason = useWaitReason(waiting);
  return (
    <p className="wait-note" role="status">
      {reason === "waking" && "Our server was asleep and is waking up. This can take about a minute."}
      {reason === "slow" && "This is taking longer than usual. Still working on it."}
    </p>
  );
}
