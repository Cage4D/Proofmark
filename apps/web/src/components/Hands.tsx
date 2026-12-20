"use client";

import type { Ref } from "react";
import { STILL, handsDraw } from "@/lib/hands";
import { useCanvas } from "@/lib/useCanvas";

const drawBoth = handsDraw("both", STILL);
const drawCode = handsDraw("code", STILL);

export function HandsCanvas({ ref, part }: { ref: Ref<HTMLCanvasElement>; part: "both" | "code" }) {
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

/** The code hand reaching for a person's hand, in text characters. `part="code"` is the 404 crop. */
export function Hands({ part = "both" }: { part?: "both" | "code" }) {
  const { ref } = useCanvas(part === "both" ? drawBoth : drawCode);
  return <HandsCanvas ref={ref} part={part} />;
}
