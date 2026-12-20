"use client";

import { useCanvas } from "@/lib/useCanvas";

const SPACING = 7;
const RIDGE = 46;
const CHECK = [[-0.38, 0.02], [-0.1, 0.3], [0.42, -0.26]] as const;
const LIGHT = (() => {
  const v = [-0.55, -0.6, 0.58];
  const length = Math.hypot(...v);
  return v.map((n) => n / length);
})();

type Point = readonly [number, number];

function distanceToSegment(px: number, py: number, a: Point, b: Point) {
  const vx = b[0] - a[0];
  const vy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((px - a[0]) * vx + (py - a[1]) * vy) / (vx * vx + vy * vy)));
  return Math.hypot(px - a[0] - t * vx, py - a[1] - t * vy);
}

function dot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/** A halftone sphere whose dots follow fingerprint ridges, with the check in accent and a tilted ring of dots. */
function drawSeal(ctx: CanvasRenderingContext2D, { width, height }: { width: number; height: number }, color: (t: string) => string) {
  const ink = color("--text");
  const accent = color("--accent");
  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.min(width, height) * 0.36;

  for (let y = cy - radius; y <= cy + radius; y += SPACING) {
    for (let x = cx - radius; x <= cx + radius; x += SPACING) {
      const nx = (x - cx) / radius;
      const ny = (y - cy) / radius;
      const r2 = nx * nx + ny * ny;
      if (r2 > 1) continue;
      const nz = Math.sqrt(1 - r2);
      const diffuse = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
      const u = Math.atan2(nx, nz);
      const v = Math.asin(ny);
      const d = Math.hypot(u * 0.9 + 0.12, v * 1.05 - 0.08);
      const ridge = 0.5 + 0.5 * Math.sin(d * RIDGE + 1.6 * Math.sin(Math.atan2(v, u) * 3 + d * 4));
      let k = Math.min(1, diffuse * (0.25 + 0.75 * ridge) + Math.pow(1 - nz, 3) * 0.3);
      ctx.fillStyle = ink;
      ctx.globalAlpha = 0.25 + 0.75 * k;
      const toCheck = Math.min(distanceToSegment(nx, ny, CHECK[0], CHECK[1]), distanceToSegment(nx, ny, CHECK[1], CHECK[2]));
      if (toCheck < 0.075) {
        ctx.fillStyle = accent;
        ctx.globalAlpha = 1;
        k = Math.max(k, 0.95);
      } else if (toCheck < 0.14) {
        k *= 0.15;
      }
      const size = SPACING * 0.48 * Math.sqrt(k);
      if (size >= 0.35) dot(ctx, x, y, size);
    }
  }

  const tilt = -0.32;
  const count = 150;
  for (let i = 0; i < count; i++) {
    const t = (i / count) * Math.PI * 2;
    const ex = Math.cos(t) * radius * 1.32;
    const ey = Math.sin(t) * radius * 0.34;
    const x = cx + ex * Math.cos(tilt) - ey * Math.sin(tilt);
    const y = cy + ex * Math.sin(tilt) + ey * Math.cos(tilt);
    if (Math.sin(t) < 0 && Math.hypot(x - cx, y - cy) < radius) continue;
    const marker = i % 25 === 0;
    ctx.fillStyle = marker ? accent : ink;
    ctx.globalAlpha = marker ? 1 : 0.55;
    dot(ctx, x, y, marker ? 3.2 : 1.3);
  }
}

export function Seal() {
  const { ref } = useCanvas(drawSeal);
  return <canvas ref={ref} className="seal" aria-hidden="true" />;
}
