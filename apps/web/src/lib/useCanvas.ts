"use client";

import { useCallback, useEffect, useRef } from "react";

export type Draw = (ctx: CanvasRenderingContext2D, size: { width: number; height: number }, color: (token: string) => string) => void;

/**
 * Draws a canvas at device resolution, again on resize, and whenever `redraw` is called.
 * Colours are read from the design tokens.
 */
export function useCanvas(draw: Draw) {
  const ref = useRef<HTMLCanvasElement>(null);
  const ready = useRef(false);

  const redraw = useCallback(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !ready.current) return;
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, width, height);
    const styles = getComputedStyle(canvas);
    draw(ctx, { width, height }, (token) => styles.getPropertyValue(token).trim());
  }, [draw]);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let live = true;
    const observer = new ResizeObserver(redraw);
    // The art is made of Geist Mono characters, so wait for the font before the first draw.
    document.fonts.load('12px "Geist Mono"').finally(() => {
      if (!live) return;
      ready.current = true;
      observer.observe(canvas);
    });
    return () => {
      live = false;
      observer.disconnect();
    };
  }, [redraw]);

  return { ref, redraw };
}
