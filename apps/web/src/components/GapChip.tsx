import { Pill, VerdictPill } from "./VerdictPill";
import type { VerdictState } from "@/lib/verdict";

/** "WAITING" keeps the chip hidden until the hands meet. "FAILED" means we have no answer, so no verdict is shown. */
export type GapCheck = VerdictState | "WAITING" | "FAILED";

/** Sits in the gap between the hands. Pressing it looks the contract up again. */
export function GapChip({ name, check, onRun }: { name: string; check: GapCheck; onRun?: () => void }) {
  return (
    <button type="button" className="pm-gapchip" data-state={check} onClick={onRun}>
      <span>{name}</span>
      <span className="gapchip-pill" role="status">
        {check === "FAILED"
          ? <Pill tone="builtin">Couldn&apos;t check. Try again.</Pill>
          : <VerdictPill verdict={check === "WAITING" ? "CHECKING" : check} />}
      </span>
      <span className="sr-only">Run the check again</span>
    </button>
  );
}
