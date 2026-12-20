"use client";

import { useEffect, useRef, useState } from "react";
import { VerdictPill } from "./VerdictPill";

/** Sits in the gap between the hands. Pressing it reruns the check: Checking…, then the same verdict. */
export function GapChip() {
  const [checking, setChecking] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function rerun() {
    clearTimeout(timer.current);
    setChecking(true);
    timer.current = setTimeout(() => setChecking(false), 900);
  }

  return (
    <button type="button" className="pm-gapchip" onClick={rerun}>
      <span aria-hidden="true">Before you sign</span>
      <span className="gapchip-pill" role="status"><VerdictPill verdict={checking ? "CHECKING" : "NONE"} /></span>
      <span className="sr-only">Run the check again</span>
    </button>
  );
}
