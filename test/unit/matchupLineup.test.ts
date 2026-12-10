import { describe, expect, it } from "vitest";
import { planStarts, slotAccepts, type LineupCandidate } from "../../src/shared/matchupLineup.js";

const c = (id: string, positions: string[], dates: string[], value: number): LineupCandidate => ({ id, positions, dates, value });
const FULL = ["PG", "SG", "G", "SF", "PF", "F", "C", "Util", "Util"];

describe("slotAccepts", () => {
  it("follows Yahoo's slot eligibility", () => {
    expect(slotAccepts("G", ["SG"])).toBe(true);
    expect(slotAccepts("G", ["SF"])).toBe(false);
    expect(slotAccepts("F", ["PF", "C"])).toBe(true);
    expect(slotAccepts("C", ["PF"])).toBe(false);
    expect(slotAccepts("Util", ["C"])).toBe(true);
  });
});

describe("planStarts", () => {
  it("everyone with a game plays when the slots fit them, bench players included", () => {
    const r = planStarts([c("a", ["PG"], ["2026-12-10", "2026-12-12"], 30), c("b", ["C"], ["2026-12-10"], 20)], FULL);
    expect(r).toEqual({ a: 2, b: 1 });
  });

  it("on a crowded day only the best fit the slots; the rest sit that day", () => {
    const ten = Array.from({ length: 10 }, (_, i) => c(`p${i}`, ["SF"], ["2026-12-10"], i));
    const r = planStarts(ten, ["SF", "Util"]);
    expect(r).toMatchObject({ p9: 1, p8: 1 });
    expect(Object.values(r).reduce((a, b) => a + b, 0)).toBe(2);
  });

  it("position limits can bench a player even with slots free", () => {
    // Two centers, one C slot and one G slot: the second center can't play.
    const r = planStarts([c("c1", ["C"], ["d"], 30), c("c2", ["C"], ["d"], 20)], ["C", "G"]);
    expect(r).toEqual({ c1: 1, c2: 0 });
  });

  it("moves an earlier pick to another slot to fit a later one", () => {
    // X (PG,SG) first takes PG; Y (PG only) still fits by moving X to G.
    const r = planStarts([c("x", ["PG", "SG"], ["d"], 30), c("y", ["PG"], ["d"], 20)], ["PG", "G"]);
    expect(r).toEqual({ x: 1, y: 1 });
  });

  it("each day is filled on its own", () => {
    const r = planStarts(
      [c("a", ["SF"], ["d1", "d2"], 30), c("b", ["SF"], ["d1"], 20), c("e", ["SF"], ["d2"], 10)],
      ["SF"],
    );
    expect(r).toEqual({ a: 2, b: 0, e: 0 });
  });

  it("a player with no positions can still take a Util slot", () => {
    expect(planStarts([c("a", [], ["d"], 1)], ["Util"])).toEqual({ a: 1 });
  });
});
