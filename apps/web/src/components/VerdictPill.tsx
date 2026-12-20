import type { ReactNode } from "react";
import { VERDICTS, type VerdictState, type VerdictTone } from "@/lib/verdict";

/** The bare pill. Use VerdictPill for verdicts; use this for statuses that share its tones. */
export function Pill({ tone, large, children }: { tone: VerdictTone; large?: boolean; children: ReactNode }) {
  return <span className={`pm-pill pm-pill--${tone}${large ? " pill-large" : ""}`}>{children}</span>;
}

type VerdictPillProps =
  | { verdict: VerdictState; short?: boolean; large?: boolean; guard?: never }
  | { guard: "allow" | "stop"; large?: boolean; verdict?: never; short?: never };

export function VerdictPill(props: VerdictPillProps) {
  if (props.guard) {
    return (
      <Pill tone={props.guard === "allow" ? "verified" : "unverified"} large={props.large}>
        {props.guard === "allow" ? "Signed: all verified" : "Stopped: not verified"}
      </Pill>
    );
  }
  const copy = VERDICTS[props.verdict];
  return (
    <Pill tone={copy.tone} large={props.large}>
      {props.short ? copy.short : copy.full}
    </Pill>
  );
}
