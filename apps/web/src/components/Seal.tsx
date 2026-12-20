"use client";

import { useState } from "react";
import { canMove, gsap, useGSAP } from "@/lib/motion";
import { useCanvas, type Draw } from "@/lib/useCanvas";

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

/** Where the hovering seal is. `time` 0 with no lean is the approved still frame. */
type Pose = { time: number; leanX: number; leanY: number };

const TURN = Math.PI * 2;
const wave = (time: number, seconds: number) => Math.sin((time / seconds) * TURN);
const MAX_LEAN = 0.38;

/** A dotted shadow that tightens and fades as the seal rises. It is what makes the seal read as floating. */
function drawShadow(ctx: CanvasRenderingContext2D, cx: number, y: number, radius: number, lift: number, strength: number) {
  const rx = radius * (0.74 - 0.16 * lift);
  const ry = radius * 0.085;
  for (let dy = -ry; dy <= ry; dy += SPACING) {
    for (let dx = -rx + (rx % SPACING); dx <= rx; dx += SPACING) {
      const edge = 1 - (dx / rx) ** 2 - (dy / ry) ** 2;
      if (edge <= 0) continue;
      ctx.globalAlpha = strength * edge * (0.5 - 0.22 * lift);
      dot(ctx, cx + dx, y + dy, 1.5);
    }
  }
}

/** A halftone sphere whose dots follow fingerprint ridges, with the check in accent and a tilted ring of dots. */
const sealDraw = (pose: Pose): Draw => (ctx, { width, height }, color) => {
  const ink = color("--text");
  const accent = color("--accent");
  const cx = width / 2;
  const radius = Math.min(width, height) * 0.36;
  const lift = (1 - Math.cos((pose.time / 6) * TURN)) / 2;
  const cy = height / 2 - lift * radius * 0.075;
  const yaw = 0.24 * wave(pose.time, 13) + pose.leanX;
  const pitch = 0.08 * wave(pose.time, 9) + pose.leanY;
  const [sinYaw, cosYaw, sinPitch, cosPitch] = [Math.sin(yaw), Math.cos(yaw), Math.sin(pitch), Math.cos(pitch)];

  if (pose.time > 0) {
    ctx.fillStyle = ink;
    drawShadow(ctx, cx, height / 2 + radius * 1.22, radius, lift, Math.min(1, pose.time / 1.5));
  }

  for (let y = cy - radius; y <= cy + radius; y += SPACING) {
    for (let x = cx - radius; x <= cx + radius; x += SPACING) {
      const nx = (x - cx) / radius;
      const ny = (y - cy) / radius;
      const r2 = nx * nx + ny * ny;
      if (r2 > 1) continue;
      const nz = Math.sqrt(1 - r2);
      const diffuse = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
      // The light stays put; the fingerprint and the check turn with the sphere.
      const py = ny * cosPitch - nz * sinPitch;
      const pz = ny * sinPitch + nz * cosPitch;
      const sx = nx * cosYaw - pz * sinYaw;
      const sz = nx * sinYaw + pz * cosYaw;
      const u = Math.atan2(sx, sz);
      const v = Math.asin(Math.max(-1, Math.min(1, py)));
      const d = Math.hypot(u * 0.9 + 0.12, v * 1.05 - 0.08);
      const ridge = 0.5 + 0.5 * Math.sin(d * RIDGE + 1.6 * Math.sin(Math.atan2(v, u) * 3 + d * 4));
      let k = Math.min(1, diffuse * (0.25 + 0.75 * ridge) + Math.pow(1 - nz, 3) * 0.3);
      ctx.fillStyle = ink;
      ctx.globalAlpha = 0.25 + 0.75 * k;
      const toCheck = Math.min(distanceToSegment(sx, py, CHECK[0], CHECK[1]), distanceToSegment(sx, py, CHECK[1], CHECK[2]));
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

  const tilt = -0.32 + 0.05 * wave(pose.time, 13);
  const count = 150;
  for (let i = 0; i < count; i++) {
    const t = (i / count + pose.time / 36) * TURN;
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
};

/**
 * Hovers for as long as it is on screen: floats, turns slowly, its ring orbits, and it leans towards the cursor.
 * It starts from the still frame, and stays on it under reduced motion.
 */
export function Seal() {
  const [pose] = useState<Pose>(() => ({ time: 0, leanX: 0, leanY: 0 }));
  const [draw] = useState(() => sealDraw(pose));
  const { ref, redraw } = useCanvas(draw);

  useGSAP(() => {
    const canvas = ref.current!;
    if (!canMove()) return;
    const leanX = gsap.quickTo(pose, "leanX", { duration: 0.9, ease: "power3.out" });
    const leanY = gsap.quickTo(pose, "leanY", { duration: 0.9, ease: "power3.out" });

    const hover = (_: number, ms: number) => {
      pose.time += Math.min(ms, 50) / 1000;
      redraw();
    };
    const look = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const box = canvas.getBoundingClientRect();
      const reach = gsap.utils.clamp(-MAX_LEAN, MAX_LEAN);
      leanX(reach(((e.clientX - box.left - box.width / 2) / window.innerWidth) * 0.9));
      leanY(reach(((e.clientY - box.top - box.height / 2) / window.innerHeight) * 0.6));
    };
    const rest = () => { leanX(0); leanY(0); };
    const stop = () => {
      gsap.ticker.remove(hover);
      window.removeEventListener("pointermove", look);
      document.documentElement.removeEventListener("pointerleave", rest);
    };

    // Nothing runs while the seal is off screen.
    const observer = new IntersectionObserver(([entry]) => {
      stop();
      if (!entry.isIntersecting) return;
      gsap.ticker.add(hover);
      window.addEventListener("pointermove", look, { passive: true });
      document.documentElement.addEventListener("pointerleave", rest);
    });
    observer.observe(canvas);
    return () => { observer.disconnect(); stop(); };
  }, { scope: ref });

  return <canvas ref={ref} className="seal" aria-hidden="true" />;
}
