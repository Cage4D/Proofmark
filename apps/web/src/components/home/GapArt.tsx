"use client";

import { useRef, useState } from "react";
import { CHECK_MS, GapChip } from "../GapChip";
import { HandsCanvas } from "../Hands";
import { STILL, handsDraw } from "@/lib/hands";
import { canMove, gsap, isAhead, useGSAP } from "@/lib/motion";
import { useCanvas } from "@/lib/useCanvas";

/**
 * Moment 1 (SITE.md §8). The hands reach for each other as they scroll in and stop short while they are still fully on
 * screen. The check appears in the gap and the wave starts in the same instant, so nobody has scrolled past it.
 * It plays once, then stays on the approved still frame.
 */
export function GapArt() {
  const root = useRef<HTMLDivElement>(null);
  const [frame] = useState(() => ({ ...STILL }));
  const [draw] = useState(() => handsDraw("both", frame));
  const { ref, redraw } = useCanvas(draw);
  const [chip, setChip] = useState<"waiting" | "checking" | "settled">("settled");
  const wave = useRef<gsap.core.Tween>(null);

  function runWave() {
    if (!canMove()) return;
    wave.current?.kill();
    wave.current = gsap.fromTo(frame, { wave: 0 }, {
      wave: 1, duration: 1.1, ease: "none", onUpdate: redraw, onComplete: () => { frame.wave = null; redraw(); },
    });
  }

  useGSAP(() => {
    const art = root.current!;
    if (!canMove() || !isAhead(art)) return;
    frame.arrive = 0;
    setChip("waiting");
    redraw();
    const settle = gsap.delayedCall(CHECK_MS / 1000, () => setChip("settled")).pause();
    // Scrubs its own value: killing the trigger rewinds that value, and the hands must stay where they met.
    const scrub = { at: 0 };
    let met = false;
    const reach = gsap.to(scrub, {
      at: 1,
      ease: "none",
      onUpdate: () => {
        if (met) return;
        frame.arrive = scrub.at;
        redraw();
      },
      onComplete: () => {
        if (met) return;
        met = true;
        frame.arrive = 1;
        redraw();
        reach.scrollTrigger?.kill();
        setChip("checking");
        settle.restart(true);
        runWave();
      },
      scrollTrigger: { trigger: art, start: "top bottom", end: "center 65%", scrub: true },
    });
    return () => { wave.current?.kill(); Object.assign(frame, STILL); };
  }, { scope: root });

  return (
    <div className="gap-art" ref={root}>
      <HandsCanvas ref={ref} part="both" />
      <GapChip state={chip} onRun={runWave} />
    </div>
  );
}
