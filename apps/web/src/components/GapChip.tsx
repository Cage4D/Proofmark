"use client";

import { useEffect, useRef, useState } from "react";
import { VerdictPill } from "./VerdictPill";
import { canMove } from "@/lib/motion";

export const CHECK_MS = 700;

/** Sits in the gap between the hands. Pressing it reruns the check: Checking…, then the same verdict. */
export function GapChip({ state = "settled", onRun }: { state?: "waiting" | "checking" | "settled"; onRun?: () => void }) {
  const [rerunning, setRerunning] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function rerun() {
    clearTimeout(timer.current);
    setRerunning(true);
    timer.current = setTimeout(() => setRerunning(false), canMove() ? CHECK_MS : 300);
    onRun?.();
  }

  return (
    <button type="button" className="pm-gapchip" data-state={state} onClick={rerun}>
      <span aria-hidden="true">Before you sign</span>
      <span className="gapchip-pill" role="status"><VerdictPill verdict={rerunning || state !== "settled" ? "CHECKING" : "NONE"} /></span>
      <span className="sr-only">Run the check again</span>
    </button>
  );
}
