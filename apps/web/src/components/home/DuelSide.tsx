"use client";

import { useRef, useState, type ReactNode } from "react";
import { GuardPreview, type GuardRow } from "../GuardDialog";
import { VerdictBlock } from "../VerdictBlock";
import { canMove, gsap, isAhead, onceInView, useGSAP } from "@/lib/motion";
import type { VerdictState } from "@/lib/verdict";

const ROW_GAP = 0.25;

/**
 * Moment 2 (SITE.md §8), one dialog. Each contract goes from "Checking…" to its verdict, then the alert slides in and
 * the safe button lights up. `turn` is its place in the pair when both dialogs share a row. The still page is the last frame.
 */
export function DuelSide({ turn, name, verdict, summary, alert, contracts, actions, note }: {
  turn: 0 | 1;
  name: string;
  verdict: VerdictState;
  summary: string;
  alert?: string;
  contracts: GuardRow[];
  actions: ReactNode;
  note: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [checked, setChecked] = useState(contracts.length);
  const [done, setDone] = useState(true);

  useGSAP(() => {
    const side = root.current!;
    if (!canMove() || !isAhead(side)) return;
    setChecked(0);
    setDone(false);

    const [alertEl] = gsap.utils.toArray<HTMLElement>(".pm-alert", side);
    const [list] = gsap.utils.toArray<HTMLElement>("ul", side);
    const late = gsap.utils.toArray<HTMLElement>(".side-note", side);
    const act = gsap.utils.toArray<HTMLElement>(".pm-dialog__act", side);
    const room = alertEl ? list.offsetTop - alertEl.offsetTop : 0;

    const timeline = gsap.timeline({ paused: true });
    contracts.forEach((_, i) => timeline.call(setChecked, [i + 1], 0.5 + i * ROW_GAP));
    const end = 0.5 + contracts.length * ROW_GAP;
    timeline.call(setDone, [true], end);
    if (alertEl) {
      timeline.fromTo(list, { y: -room }, { y: 0, duration: 0.35, ease: "power3.out" }, end);
      timeline.fromTo(alertEl, { autoAlpha: 0, y: -10 }, { autoAlpha: 1, y: 0, duration: 0.35, ease: "power3.out" }, end + 0.05);
    }
    timeline.fromTo(act, { opacity: 0.35 }, { opacity: 1, duration: 0.25, ease: "power2.out" }, end + 0.15);
    timeline.fromTo(late, { opacity: 0 }, { opacity: 1, duration: 0.25 }, end + 0.2);
    timeline.progress(0.0001).progress(0);

    const sideBySide = window.matchMedia("(min-width: 901px)").matches;
    let wait: gsap.core.Tween | undefined;
    const stop = onceInView(side.querySelector(".pm-dialog")!, () => {
      wait = gsap.delayedCall(sideBySide ? turn * (timeline.duration() + 0.1) : 0, () => timeline.play());
    });
    return () => { stop(); wait?.kill(); };
  }, { scope: root });

  return (
    <div className="side" ref={root}>
      <VerdictBlock name={name} verdict={done ? verdict : "CHECKING"} />
      <GuardPreview summary={summary} alert={alert} contracts={contracts} checked={checked} done={done} actions={actions} />
      <p className="side-note">{note}</p>
    </div>
  );
}
