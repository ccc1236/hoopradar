/** A player who could start: his positions, his remaining game dates, and how much he is worth starting. */
export interface LineupCandidate {
  id: string;
  positions: string[];
  dates: string[];
  /** Higher starts first when a day is crowded (the forecast uses L10 minutes per game). */
  value: number;
}

/** Positions each Yahoo slot takes. Util, or a slot not listed here, takes anyone. */
const SLOT_POSITIONS: Record<string, readonly string[]> = {
  PG: ["PG"],
  SG: ["SG"],
  G: ["PG", "SG"],
  SF: ["SF"],
  PF: ["PF"],
  F: ["SF", "PF"],
  C: ["C"],
};

export function slotAccepts(slot: string, positions: readonly string[]): boolean {
  const ok = SLOT_POSITIONS[slot];
  return !ok || positions.some((p) => ok.includes(p));
}

/**
 * How many games each candidate starts: on every date, players with a game fill
 * the active slots best first. A player who doesn't fit (slots full, or no slot
 * takes his positions) sits that day. Adding players by value and keeping the
 * set placeable is optimal here (the placeable sets form a transversal matroid);
 * placeability is checked with augmenting paths, so an earlier pick can move to
 * another slot to make room.
 */
export function planStarts(candidates: readonly LineupCandidate[], slots: readonly string[]): Record<string, number> {
  const starts: Record<string, number> = Object.fromEntries(candidates.map((c) => [c.id, 0]));
  const dates = [...new Set(candidates.flatMap((c) => c.dates))].sort();
  for (const date of dates) {
    const playing = candidates
      .filter((c) => c.dates.includes(date))
      .sort((a, b) => b.value - a.value || a.id.localeCompare(b.id));
    const owner: (LineupCandidate | null)[] = slots.map(() => null);
    const place = (p: LineupCandidate, seen: Set<number>): boolean => {
      for (let s = 0; s < slots.length; s++) {
        if (seen.has(s) || !slotAccepts(slots[s]!, p.positions)) continue;
        seen.add(s);
        const current = owner[s];
        if (!current || place(current, seen)) {
          owner[s] = p;
          return true;
        }
      }
      return false;
    };
    for (const p of playing) {
      if (place(p, new Set())) starts[p.id]!++;
    }
  }
  return starts;
}
