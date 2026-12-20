"use client";

import { HANDS, HANDS_SPLIT } from "@/lib/hands-data";
import { useCanvas } from "@/lib/useCanvas";

const RAMP = " .,:;-=+*#";

function drawColumns(from: number, to: number) {
  return (ctx: CanvasRenderingContext2D, { width, height }: { width: number; height: number }, color: (t: string) => string) => {
    const cellW = width / (to - from);
    const cellH = height / HANDS.length;
    const code = color("--accent");
    const person = color("--soft");
    ctx.font = `${Math.max(6, cellH * 0.95)}px ${color("--font-mono")}`;
    ctx.textBaseline = "top";
    HANDS.forEach((row, y) => {
      for (let x = from; x < to; x++) {
        const level = Number(row[x]);
        if (!level) continue;
        const isCode = x < HANDS_SPLIT;
        ctx.fillStyle = isCode ? code : person;
        ctx.globalAlpha = isCode ? 0.22 + (0.62 * level) / 9 : 0.24 + (0.72 * level) / 9;
        ctx.fillText(RAMP[level], (x - from) * cellW, y * cellH);
      }
    });
  };
}

const drawBoth = drawColumns(0, HANDS[0].length);
const drawCode = drawColumns(0, HANDS_SPLIT);

/** The code hand reaching for a person's hand, in text characters. `part="code"` is the 404 crop. */
export function Hands({ part = "both" }: { part?: "both" | "code" }) {
  const ref = useCanvas(part === "both" ? drawBoth : drawCode);
  return (
    <canvas
      ref={ref}
      role="img"
      className={`hands hands--${part}`}
      aria-label={
        part === "both"
          ? "A hand made of code and a person's hand reaching toward each other, drawn in text characters"
          : "A hand made of code, reaching out, drawn in text characters"
      }
    />
  );
}
