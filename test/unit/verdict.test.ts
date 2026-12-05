import { describe, expect, it } from "vitest";
import { computeVerdict, movesFor, axisDelta } from "../../src/shared/verdict.js";
import { SPIDER_AXES } from "../../src/shared/spiderAxes.js";
import type { SpiderData, WindowSlice } from "../../src/shared/spider.js";

function slice(pcts: (number | undefined)[]): WindowSlice {
  const percentiles: WindowSlice["percentiles"] = {};
  SPIDER_AXES.forEach((a, i) => { const v = pcts[i]; if (v !== undefined) percentiles[a.key] = v; });
  return { values: {}, percentiles, ranks: {}, n: {}, leagueAvg: {} };
}
function data(season: (number | undefined)[] | null, l5: (number | undefined)[] | null, extra: Partial<SpiderData> = {}): SpiderData {
  return { name: "P", team: "ATL", position: "F", perMode: "PerGame",
    windows: { season: season && slice(season), L10: null, L5: l5 && slice(l5) }, ...extra };
}
const UP_S = [55, 80, 88, 78, 75, 60, 30, 62, 79];
const UP_5 = [74, 72, 94, 88, 58, 68, 52, 76, 72]; // d = 19,-8,6,10,-17,8,22,14,-7

describe("computeVerdict", () => {
  it("trending up when ups beat downs by 3", () => {
    expect(computeVerdict(data(UP_S, UP_5))).toEqual({ kind: "up", grade: "▲ 6/9", headline: "Trending up", sub: "Last 5 up on 6 of 9 stats, down on 3" });
  });
  it("cooling off when downs beat ups by 3", () => {
    const v = computeVerdict(data([70,82,55,50,60,45,55,68,80], [48,66,50,44,52,47,40,52,78]));
    expect(v).toEqual({ kind: "cool", grade: "▼ 7/9", headline: "Cooling off", sub: "Last 5 down on 7 of 9 stats, up on 0" });
  });
  it("steady with every stat about the same", () => {
    const v = computeVerdict(data([62,66,40,48,72,45,78,64,52], [65,64,43,46,70,47,75,66,51]));
    expect(v).toEqual({ kind: "steady", grade: "= 9/9", headline: "Steady", sub: "Last 5 about the same as his season on 9 of 9" });
  });
  it("steady but mixed spells out ups and downs", () => {
    const v = computeVerdict(data([50,50,50,50,50,50,50,50,50], [60,60,60,60,40,40,50,50,50]));
    expect(v.kind).toBe("steady");
    expect(v.sub).toBe("Mixed: up on 4, down on 2, 3 about the same");
    expect(v.grade).toBe("= 3/9");
  });
  it("counts a move of exactly 5 and ignores 4", () => {
    const v = computeVerdict(data([50,50,50,50,50,50,50,50,50], [55,55,55,54,54,54,54,54,54]));
    expect(v.kind).toBe("up");
    expect(v.grade).toBe("▲ 3/9");
  });
  it("leaves out a stat missing in either window", () => {
    const l5: (number | undefined)[] = [...UP_5]; l5[8] = undefined;
    expect(computeVerdict(data(UP_S, l5)).grade).toBe("▲ 6/8");
  });
  it("a player who is still out beats every other rule", () => {
    const v = computeVerdict(data(UP_S, UP_5, { lastPlayed: { date: "2026-10-12T00:00:00", daysAgo: 21, teamGamesSince: 9, old: true } }));
    expect(v).toEqual({ kind: "absent", grade: null, headline: "Out since Oct 12", sub: "His last 5 are from before then" });
  });
  it("not enough games when Season or L5 is missing", () => {
    expect(computeVerdict(data(UP_S, null))).toEqual({ kind: "none", grade: null, headline: "Not enough games yet", sub: "" });
    expect(computeVerdict(data(null, UP_5)).kind).toBe("none");
  });
});

describe("movesFor", () => {
  it("returns the six largest moves, largest first", () => {
    const r = movesFor(data(UP_S, UP_5))!;
    expect(r.compare).toBe("L5");
    expect(r.moves.map((m) => [m.key, m.delta])).toEqual([
      ["TOV", 22], ["FG3M", 19], ["STL", -17], ["TS_PCT", 14], ["AST", 10], ["PTS", -8],
    ]);
  });
  it("breaks ties in axis order", () => {
    const r = movesFor(data([50,50,50,50,50,50,50,50,50], [60,40,60,50,50,50,50,50,50]), 3)!;
    expect(r.moves.map((m) => m.key)).toEqual(["FG3M", "PTS", "REB"]);
  });
  it("falls back to L10 when L5 is missing", () => {
    const d = data(UP_S, null); d.windows.L10 = slice(UP_5);
    expect(movesFor(d)!.compare).toBe("L10");
  });
  it("is null without Season", () => {
    expect(movesFor(data(null, UP_5))).toBeNull();
  });
  it("skips a stat missing in either window", () => {
    const l5: (number | undefined)[] = [...UP_5]; l5[6] = undefined;
    expect(movesFor(data(UP_S, l5))!.moves.map((m) => m.key)).not.toContain("TOV");
  });
});

describe("axisDelta", () => {
  it("is L5 minus Season, or null when either is missing", () => {
    expect(axisDelta(data(UP_S, UP_5), "TOV")).toBe(22);
    expect(axisDelta(data(UP_S, null), "TOV")).toBeNull();
  });
  it("rounds percentile changes so a one-decimal move of exactly 5 counts", () => {
    // 8.2 - 3.2 is 4.999999999999999 in floating point
    const v = computeVerdict(data([3.2,3.2,3.2,50,50,50,50,50,50], [8.2,8.2,8.2,50,50,50,50,50,50]));
    expect(v.kind).toBe("up");
    expect(movesFor(data([33.1,50,50,50,50,50,50,50,50], [45.3,50,50,50,50,50,50,50,50]))!.moves[0]!.delta).toBe(12.2);
  });
  it("not enough games when no stat has both percentiles", () => {
    const none = [undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined];
    expect(computeVerdict(data(UP_S, none)).kind).toBe("none");
  });
});
