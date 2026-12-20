import { HANDS, HANDS_SPLIT } from "./hands-data";
import type { Draw } from "./useCanvas";

/** Draws the hands at any moment of "The gap" (SITE.md §8). `arrive: 1, wave: null` is the approved still frame. */
export type HandsFrame = {
  /** 0: hands apart and scrambled. 1: resolved, fingertips stopping short of touching. */
  arrive: number;
  /** 0 to 1 while the wave runs from the fingertips to the wrists, otherwise null. */
  wave: number | null;
};

export const STILL: HandsFrame = { arrive: 1, wave: null };

const RAMP = " .,:;-=+*#";
const JUNK = "$/@&%#*+=<>!?~";
const COLS = HANDS[0].length;
const ROWS = HANDS.length;
const TRAVEL = 0.12;
const DIMMED = 0.62;
const CREST = 5;

type Cell = { x: number; y: number; level: number; code: boolean; resolveAt: number; seed: number };

const CELLS: Cell[] = HANDS.flatMap((row, y) =>
  [...row].flatMap((char, x) => {
    const level = Number(char);
    if (!level) return [];
    const seed = (Math.imul(x + 1, 73856093) ^ Math.imul(y + 1, 19349663)) >>> 0;
    return [{ x, y, level, code: x < HANDS_SPLIT, resolveAt: 0.3 + ((seed % 997) / 997) * 0.62, seed }];
  }),
);

/** Distance of every cell from its own hand's fingertip, measured along the hand. Worked out once, on the first wave. */
let distances: { along: Float32Array; longest: number } | null = null;

function fingertipDistances() {
  if (distances) return distances;
  const at = (x: number, y: number) => y * COLS + x;
  // Widen each hand by two cells so dark patches inside it don't block the path, without bridging the gap.
  const inHand = new Uint8Array(COLS * ROWS);
  for (const { x, y, code } of CELLS) {
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < COLS && ny < ROWS && nx < HANDS_SPLIT === code) inHand[at(nx, ny)] = 1;
    }
  }
  let tipCode = 0, tipPerson = COLS;
  inHand.forEach((on, i) => {
    if (!on) return;
    const x = i % COLS;
    if (x < HANDS_SPLIT) tipCode = Math.max(tipCode, x);
    else tipPerson = Math.min(tipPerson, x);
  });
  const along = new Float32Array(COLS * ROWS).fill(Infinity);
  const queue: number[] = [];
  inHand.forEach((on, i) => {
    const x = i % COLS;
    if (on && (x < HANDS_SPLIT ? x >= tipCode - 1 : x <= tipPerson + 1)) { along[i] = 0; queue.push(i); }
  });
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head], x = i % COLS, y = Math.floor(i / COLS);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy;
      if ((!dx && !dy) || nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
      const j = at(nx, ny), reach = along[i] + (dx && dy ? 1.41 : 1);
      if (inHand[j] && reach < along[j]) { along[j] = reach; queue.push(j); }
    }
  }
  distances = { along, longest: along.reduce((max, d) => (d < Infinity ? Math.max(max, d) : max), 0) };
  return distances;
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const crest = (d: number, centre: number) => Math.exp(-((d - centre) ** 2) / (2 * CREST * CREST));

export function handsDraw(part: "both" | "code", frame: HandsFrame): Draw {
  const cols = part === "both" ? COLS : HANDS_SPLIT;
  return (ctx, { width, height }, color) => {
    const { arrive, wave } = frame;
    const cellW = width / cols;
    const cellH = height / ROWS;
    const inks = { code: color("--accent"), person: color("--soft") };
    const waving = wave === null ? null : {
      ...fingertipDistances(), ice: rgb(color("--wave")), code: rgb(inks.code), person: rgb(inks.person),
    };
    const front = waving ? wave! * (waving.longest + 24) - 6 : 0;
    const shift = (1 - arrive) * TRAVEL * width;
    const tick = Math.floor(arrive * 28);
    ctx.font = `${Math.max(6, cellH * 0.95)}px ${color("--font-mono")}`;
    ctx.textBaseline = "top";

    for (const { x, y, level, code, resolveAt, seed } of CELLS) {
      if (x >= cols) continue;
      let alpha = code ? 0.22 + (0.62 * level) / 9 : 0.24 + (0.72 * level) / 9;
      let char = arrive < resolveAt ? JUNK[(seed + tick) % JUNK.length] : RAMP[level];
      let ink = code ? inks.code : inks.person;
      if (waving) {
        const d = waving.along[y * COLS + x];
        // A smaller second crest follows 18 cells behind the first.
        const lift = Math.max(crest(d, front), 0.6 * crest(d, front - 18));
        alpha *= DIMMED;
        if (lift > 0.04) {
          char = RAMP[Math.min(9, level + Math.round(lift * 6))];
          alpha = Math.min(1, alpha + lift * 0.9);
          const base = code ? waving.code : waving.person;
          ink = `rgb(${base.map((b, i) => Math.round(b + (waving.ice[i] - b) * Math.min(1, lift * 1.6))).join(" ")})`;
        }
      }
      ctx.fillStyle = ink;
      ctx.globalAlpha = alpha;
      ctx.fillText(char, x * cellW + (code ? -shift : shift), y * cellH);
    }
  };
}
