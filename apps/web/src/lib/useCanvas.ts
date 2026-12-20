"use client";

import { useEffect, useRef } from "react";

type Draw = (ctx: CanvasRenderingContext2D, size: { width: number; height: number }, color: (token: string) => string) => void;

/** Draws a still canvas at device resolution, again on resize. Colours are read from the design tokens. */
export function useCanvas(draw: Draw) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;

    const render = () => {
      const { clientWidth: width, clientHeight: height } = canvas;
      const ctx = canvas.getContext("2d");
      if (!ctx || !width || !height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.scale(dpr, dpr);
      const styles = getComputedStyle(canvas);
      draw(ctx, { width, height }, (token) => styles.getPropertyValue(token).trim());
    };

    let live = true;
    const observer = new ResizeObserver(render);
    // The art is made of Geist Mono characters, so wait for the font before the first draw.
    document.fonts.load('12px "Geist Mono"').finally(() => {
      if (live) observer.observe(canvas);
    });
    return () => {
      live = false;
      observer.disconnect();
    };
  }, [draw]);

  return ref;
}
