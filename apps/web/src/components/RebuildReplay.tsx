"use client";

import { useRef, useState, type ComponentProps } from "react";
import { RebuildTerminal } from "./RebuildTerminal";
import { canMove, gsap, isAhead, onceInView, useGSAP } from "@/lib/motion";

/** The rebuild terminal typing itself once when it comes into view. Everything keeps its place, so nothing moves around it. */
export function RebuildReplay(props: Omit<ComponentProps<typeof RebuildTerminal>, "typed" | "progress">) {
  const root = useRef<HTMLDivElement>(null);
  const length = props.steps.join("").length;
  const [typed, setTyped] = useState(length);
  const [progress, setProgress] = useState(1);

  useGSAP(() => {
    if (!canMove() || !isAhead(root.current!)) return;
    setTyped(0);
    setProgress(0);
    const now = { typed: 0, progress: 0 };
    const timeline = gsap.timeline({ paused: true })
      .to(now, { typed: length, duration: 1.2, ease: "none", onUpdate: () => setTyped(Math.round(now.typed)) })
      .to(now, { progress: 1, duration: 0.7, ease: "power1.inOut", onUpdate: () => setProgress(Math.round(now.progress * 30) / 30) });
    return onceInView(root.current!, () => timeline.play());
  }, { scope: root });

  return <div ref={root}><RebuildTerminal {...props} typed={typed} progress={progress} /></div>;
}
