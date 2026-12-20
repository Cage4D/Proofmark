"use client";

import { useCallback } from "react";
import { useCanvas } from "@/lib/useCanvas";

const ICONS = {
  person: ["...###...", "..#####..", "..#####..", "...###...", ".........", ".#######.", "#########", "#########", "#########"],
  wallet: [".........", "########.", "#.......#", "#....####", "#....#.##", "#....####", "#.......#", "#########", "........."],
  code: [".........", "..#...#..", ".#.....#.", "#...#...#", "#..#....#", "#.#.....#", ".#.....#.", "..#...#..", "........."],
  eye: [".........", "...###...", ".#######.", "##.###.##", "#..#.#..#", "##.###.##", ".#######.", "...###...", "........."],
};

export type AudienceIcon = keyof typeof ICONS;

function DotIcon({ icon }: { icon: AudienceIcon }) {
  const draw = useCallback<Parameters<typeof useCanvas>[0]>((ctx, { width }, color) => {
    const cell = width / 9;
    ICONS[icon].forEach((row, y) => [...row].forEach((ch, x) => {
      const on = ch === "#";
      ctx.fillStyle = color(on ? "--accent" : "--text");
      ctx.globalAlpha = on ? 1 : 0.08;
      ctx.beginPath();
      ctx.arc(x * cell + cell / 2, y * cell + cell / 2, cell * (on ? 0.38 : 0.16), 0, Math.PI * 2);
      ctx.fill();
    }));
  }, [icon]);
  const { ref } = useCanvas(draw);
  return <canvas ref={ref} aria-hidden="true" />;
}

export function AudienceCard({ icon, title, children }: { icon: AudienceIcon; title: string; children: string }) {
  return (
    <div className="pm-aud">
      <DotIcon icon={icon} />
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  );
}
