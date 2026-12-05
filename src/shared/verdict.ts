import type { SpiderData, SpiderStatKey, WindowSlice } from "./spider.js";
import { SPIDER_AXES } from "./spiderAxes.js";
import { lastPlayedDate } from "./lastPlayed.js";

/** Percentile points L5 must move from Season to count as up or down. */
export const MOVE_THRESHOLD = 5;
/** How many more ups than downs (or downs than ups) a verdict needs. */
export const LEAD_THRESHOLD = 3;
/** Percentile points a move needs for an arrow on the radar. */
export const ARROW_THRESHOLD = 8;
/** Rows in the biggest moves table. */
export const TOP_MOVES = 6;

export type VerdictKind = "up" | "cool" | "steady" | "absent" | "none";

export interface Verdict {
  kind: VerdictKind;
  grade: string | null;
  headline: string;
  sub: string;
}

export interface Move {
  key: SpiderStatKey;
  delta: number;
}

export interface MovesResult {
  compare: "L5" | "L10";
  moves: Move[];
}

/** Percentiles carry one decimal; round the change so 8.2 - 3.2 is 5, not 4.999... */
function round1(x: number): number {
  return Math.round(x * 10) / 10;
}

function pct(slice: WindowSlice | null, key: SpiderStatKey): number | null {
  const v = slice?.percentiles[key];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

/** Percentile change per axis (radar order), skipping axes missing in either window. */
function deltas(from: WindowSlice, to: WindowSlice): Move[] {
  const out: Move[] = [];
  for (const { key } of SPIDER_AXES) {
    const a = pct(from, key);
    const b = pct(to, key);
    if (a !== null && b !== null) out.push({ key, delta: round1(b - a) });
  }
  return out;
}

/** L5 minus Season percentile for one axis, or null when either is missing. */
export function axisDelta(data: SpiderData, key: SpiderStatKey): number | null {
  const a = pct(data.windows.season, key);
  const b = pct(data.windows.L5, key);
  return a === null || b === null ? null : round1(b - a);
}

/** Trending up, cooling off, steady, out since (still out), or not enough games (see the 2026-12-05 radar card design). */
export function computeVerdict(data: SpiderData): Verdict {
  if (data.lastPlayed?.old) {
    return { kind: "absent", grade: null, headline: `Out since ${lastPlayedDate(data.lastPlayed)}`, sub: "His last 5 are from before then" };
  }
  const { season, L5 } = data.windows;
  if (!season || !L5) return { kind: "none", grade: null, headline: "Not enough games yet", sub: "" };

  const ds = deltas(season, L5);
  const total = ds.length;
  if (total === 0) return { kind: "none", grade: null, headline: "Not enough games yet", sub: "" };
  const ups = ds.filter((m) => m.delta >= MOVE_THRESHOLD).length;
  const downs = ds.filter((m) => m.delta <= -MOVE_THRESHOLD).length;
  const same = total - ups - downs;

  if (ups - downs >= LEAD_THRESHOLD) {
    return { kind: "up", grade: `▲ ${ups}/${total}`, headline: "Trending up", sub: `Last 5 up on ${ups} of ${total} stats, down on ${downs}` };
  }
  if (downs - ups >= LEAD_THRESHOLD) {
    return { kind: "cool", grade: `▼ ${downs}/${total}`, headline: "Cooling off", sub: `Last 5 down on ${downs} of ${total} stats, up on ${ups}` };
  }
  const sub = ups === 0 && downs === 0
    ? `Last 5 about the same as his season on ${same} of ${total}`
    : `Mixed: up on ${ups}, down on ${downs}, ${same} about the same`;
  return { kind: "steady", grade: `= ${same}/${total}`, headline: "Steady", sub };
}

/** The largest percentile moves against Season: L5, or L10 when L5 is missing. */
export function movesFor(data: SpiderData, limit: number = TOP_MOVES): MovesResult | null {
  const { season, L10, L5 } = data.windows;
  if (!season) return null;
  const compare = L5 ? "L5" : L10 ? "L10" : null;
  const to = L5 ?? L10;
  if (!compare || !to) return null;
  // Array.prototype.sort is stable, so ties keep radar order.
  const moves = deltas(season, to).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)).slice(0, limit);
  return { compare, moves };
}
