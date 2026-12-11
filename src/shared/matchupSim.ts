import { GAME_FIELDS, type GameLine } from "./matchup.js";
import { decide, emptyTotals, ruleFor, type CategoryRule, type Totals } from "./matchupCategories.js";

export interface SimSide {
  /** Yahoo's totals so far this week. */
  totals: Totals;
  /** Counted players: their last games to replay, and how many games each has left. */
  players: { games: GameLine[]; gamesLeft: number }[];
}

export interface SimCategory {
  label: string;
  supported: boolean;
  /** Shares of simulated weeks, 0 to 1, from the left team's side. All 0 when unsupported. */
  win: number;
  tie: number;
  loss: number;
}

export interface SimResult {
  categories: SimCategory[];
  /** Null when any category is unsupported: the week can't be called without it. */
  week: { win: number; draw: number; loss: number } | null;
  /** The most frequent category score (wins, losses, ties for the left team) and its share. */
  mostLikely: { w: number; l: number; t: number; share: number } | null;
  /** Up to 5 most frequent category scores, most frequent first (empty when the week can't be called). */
  topScores: { w: number; l: number; t: number; share: number }[];
}

/** A stable 32-bit hash (FNV-1a), so a page's seed stays the same across reloads. */
export function seedFrom(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32: a small seeded generator returning floats in [0, 1). */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const N = GAME_FIELDS.length;

/** Current totals plus one random replay of every remaining game, into `out`. */
function playOut(side: SimSide, base: Float64Array, out: Totals, rand: () => number, acc: Float64Array): void {
  acc.set(base);
  for (const p of side.players) {
    if (p.games.length === 0) continue;
    for (let g = 0; g < p.gamesLeft; g++) {
      const line = p.games[Math.floor(rand() * p.games.length)]!;
      for (let i = 0; i < N; i++) acc[i]! += line[i] ?? 0;
    }
  }
  for (let i = 0; i < N; i++) out[GAME_FIELDS[i]!] = acc[i]!;
}

/**
 * Replays the rest of the week `runs` times: each remaining game of each counted
 * player is one of his last games, drawn uniformly with replacement. Categories
 * are decided as Yahoo does (see decide); the left team wins the week with more
 * categories won than lost, and draws when they are level.
 */
export function simulateMatchup(
  categories: { label: string; title: string; unsupported?: boolean }[],
  mine: SimSide,
  theirs: SimSide,
  opts: { runs?: number; seed?: number } = {},
): SimResult {
  const runs = opts.runs ?? 10_000;
  const rand = rng(opts.seed ?? 1);
  const rules: (CategoryRule | null)[] = categories.map((c) => (c.unsupported ? null : ruleFor(c)));
  const supported = rules.every((r) => r !== null);
  const counts = rules.map(() => ({ W: 0, T: 0, L: 0 }));
  const week = { win: 0, draw: 0, loss: 0 };
  const scores = new Map<string, number>();

  const baseOf = (s: SimSide): Float64Array => Float64Array.from(GAME_FIELDS, (f) => s.totals[f] ?? 0);
  const [baseA, baseB] = [baseOf(mine), baseOf(theirs)];
  const [accA, accB] = [new Float64Array(N), new Float64Array(N)];
  const [a, b] = [emptyTotals(), emptyTotals()];

  for (let run = 0; run < runs; run++) {
    playOut(mine, baseA, a, rand, accA);
    playOut(theirs, baseB, b, rand, accB);
    let w = 0;
    let l = 0;
    let t = 0;
    rules.forEach((rule, i) => {
      if (!rule) return;
      const r = decide(rule, a, b);
      counts[i]![r]++;
      if (r === "W") w++;
      else if (r === "L") l++;
      else t++;
    });
    if (!supported) continue;
    if (w > l) week.win++;
    else if (w < l) week.loss++;
    else week.draw++;
    const key = `${w}-${l}-${t}`;
    scores.set(key, (scores.get(key) ?? 0) + 1);
  }

  // Stable sort: equal counts keep first-seen order, so the most likely score is unchanged.
  const topScores: SimResult["topScores"] = supported
    ? Array.from(scores)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([key, n]) => {
          const [w, l, t] = key.split("-").map(Number);
          return { w: w!, l: l!, t: t!, share: n / runs };
        })
    : [];
  const mostLikely: SimResult["mostLikely"] = topScores[0] ?? null;

  return {
    categories: categories.map((c, i) => {
      const n = counts[i]!;
      const ok = rules[i] !== null;
      return { label: c.label, supported: ok, win: ok ? n.W / runs : 0, tie: ok ? n.T / runs : 0, loss: ok ? n.L / runs : 0 };
    }),
    week: supported ? { win: week.win / runs, draw: week.draw / runs, loss: week.loss / runs } : null,
    mostLikely,
    topScores,
  };
}
