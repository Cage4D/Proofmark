"use client";

import { useEffect, useState } from "react";
import { create } from "zustand";

/** Free hosting puts the API to sleep after about 15 idle minutes. After 10 we no longer assume it is awake. */
const AWAKE_FOR = 10 * 60_000;
const SLOW_AFTER = 5_000;

const useServerStatus = create<{ answeredAt: number }>(() => ({ answeredAt: 0 }));

export const serverAnswered = () => useServerStatus.setState({ answeredAt: Date.now() });
export const serverUnreachable = () => useServerStatus.setState({ answeredAt: 0 });
export const isServerAwake = () => Date.now() - useServerStatus.getState().answeredAt < AWAKE_FOR;

/** Null for the first five seconds of a wait, then the honest reason it is slow. */
export function useWaitReason(waiting: boolean): "waking" | "slow" | null {
  const [slow, setSlow] = useState(false);
  // Subscribing keeps the reason right when another request gets the first answer.
  useServerStatus((s) => s.answeredAt);
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER);
    return () => { clearTimeout(timer); setSlow(false); };
  }, [waiting]);
  if (!waiting || !slow) return null;
  return isServerAwake() ? "slow" : "waking";
}
