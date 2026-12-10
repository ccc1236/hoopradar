import { describe, expect, it } from "vitest";
import { categoryValue, decide, emptyTotals, ruleFor, totalsFromPage, type Totals } from "../../src/shared/matchupCategories.js";

const t = (v: Partial<Totals>): Totals => ({ ...emptyTotals(), ...v });
const cat = (label: string, title: string) => ({ label, title });
const FG = ruleFor(cat("FG%", "Field Goal Percentage"))!;
const AT = ruleFor(cat("A/T", "Assist/Turnover Ratio"))!;
const TO = ruleFor(cat("TO", "Turnovers"))!;
const PTS = ruleFor(cat("PTS", "Points Scored"))!;

// The owner's league page (week 7): categories with Yahoo's header titles.
const PAGE_CATS = [
  cat("FGM/A", "Field Goals Made/Field Goals Attempted"), cat("FG%", "Field Goal Percentage"), cat("FTM", "Free Throws Made"),
  cat("FTA", "Free Throws Attempted"), cat("FT%", "Free Throw Percentage"), cat("3PTM", "3-point Shots Made"),
  cat("PTS", "Points Scored"), cat("REB", "Total Rebounds"), cat("AST", "Assists"), cat("ST", "Steals"),
  cat("BLK", "Blocked Shots"), cat("TO", "Turnovers"), cat("A/T", "Assist/Turnover Ratio"),
];

describe("ruleFor", () => {
  it("knows all 24 categories the game logs can compute, by Yahoo's full name", () => {
    const titles = ["Games Played", "Minutes Played", "Field Goals Attempted", "Field Goals Made", "Field Goal Percentage",
      "Free Throws Attempted", "Free Throws Made", "Free Throw Percentage", "3-point Shots Attempted", "3-point Shots Made",
      "3-point Percentage", "Points Scored", "Offensive Rebounds", "Defensive Rebounds", "Total Rebounds", "Assists", "Steals",
      "Blocked Shots", "Turnovers", "Assist/Turnover Ratio", "Personal Fouls", "Times Fouled Out", "Double-Doubles", "Triple-Doubles"];
    for (const title of titles) expect(ruleFor(cat("?", title)), title).not.toBeNull();
  });

  it("does not support Games Started, Technical Fouls, Ejections or Flagrant Fouls", () => {
    for (const title of ["Games Started", "Technical Fouls", "Ejections", "Flagrant Fouls"]) expect(ruleFor(cat("?", title))).toBeNull();
  });

  it("falls back to the short label when there is no title", () => {
    expect(ruleFor(cat("3PTM", ""))).not.toBeNull();
    expect(ruleFor(cat("XYZ", ""))).toBeNull();
  });

  it("lower wins for turnovers, personal fouls and times fouled out", () => {
    expect(TO.lowerWins).toBe(true);
    expect(ruleFor(cat("PF", "Personal Fouls"))!.lowerWins).toBe(true);
    expect(ruleFor(cat("?", "Times Fouled Out"))!.lowerWins).toBe(true);
    expect(PTS.lowerWins).toBe(false);
  });
});

describe("categoryValue and decide", () => {
  it("percentages and A/T come from summed makes, attempts, assists and turnovers", () => {
    expect(categoryValue(FG, t({ FGM: 273, FGA: 534 }))).toBeCloseTo(0.5112, 4);
    expect(categoryValue(AT, t({ AST: 157, TOV: 57 }))).toBeCloseTo(2.754, 3);
    expect(categoryValue(FG, t({}))).toBeNull();
  });

  it("TO is won by the lower total", () => {
    expect(decide(TO, t({ TOV: 51 }), t({ TOV: 57 }))).toBe("W");
    expect(decide(TO, t({ TOV: 57 }), t({ TOV: 51 }))).toBe("L");
  });

  it("ties at Yahoo's displayed precision: 3 decimals for percentages, 2 for A/T, whole numbers for counts", () => {
    expect(decide(FG, t({ FGM: 5116, FGA: 10000 }), t({ FGM: 5109, FGA: 10000 }))).toBe("W"); // .512 vs .511;
    expect(decide(FG, t({ FGM: 51114, FGA: 100000 }), t({ FGM: 51108, FGA: 100000 }))).toBe("T");
    expect(decide(AT, t({ AST: 2751, TOV: 1000 }), t({ AST: 2749, TOV: 1000 }))).toBe("T"); // 2.75 vs 2.75
    expect(decide(PTS, t({ PTS: 500 }), t({ PTS: 500 }))).toBe("T");
  });

  it("no attempts on both sides is a tie; on one side, that side loses", () => {
    expect(decide(FG, t({}), t({}))).toBe("T");
    expect(decide(FG, t({}), t({ FGM: 1, FGA: 2 }))).toBe("L");
  });
});

describe("totalsFromPage", () => {
  it("reads Yahoo's totals row, splitting FGM/A", () => {
    const { totals, missing } = totalsFromPage(PAGE_CATS, {
      "FGM/A": "273/534", "FG%": ".511", FTM: "100", FTA: "137", "FT%": ".730", "3PTM": "50", PTS: "696",
      REB: "182", AST: "157", ST: "30", BLK: "23", TO: "57", "A/T": "2.75",
    });
    expect(totals).toMatchObject({ FGM: 273, FGA: 534, FTM: 100, FTA: 137, FG3M: 50, PTS: 696, REB: 182, AST: 157, STL: 30, BLK: 23, TOV: 57 });
    expect(missing).toEqual([]);
  });

  it("reads numbers with thousands separators", () => {
    expect(totalsFromPage([cat("PTS", "Points Scored")], { PTS: "1,204" }).totals.PTS).toBe(1204);
  });

  it("lists scoring categories whose makes and attempts the page does not show", () => {
    const { missing } = totalsFromPage([{ ...cat("3PT%", "3-point Percentage"), scoring: true }], { "3PT%": ".400" });
    expect(missing).toEqual(["3PT%"]);
  });

  it("a week with no games yet: Yahoo's '-' cells read as 0, not as missing", () => {
    const row: Record<string, string> = Object.fromEntries(PAGE_CATS.map((c) => [c.label, "-"]));
    row["FGM/A"] = "-/-";
    const { totals, missing } = totalsFromPage(PAGE_CATS.map((c) => ({ ...c, scoring: !["FGM/A", "FTA"].includes(c.label) })), row);
    expect(missing).toEqual([]);
    expect(totals).toMatchObject({ FGM: 0, FGA: 0, PTS: 0, TOV: 0 });
  });

  it("a league without a TO column: turnovers come from AST and the shown A/T", () => {
    const cats = [{ ...cat("AST", "Assists"), scoring: true }, { ...cat("A/T", "Assist/Turnover Ratio"), scoring: true }];
    const { totals, missing } = totalsFromPage(cats, { AST: "107", "A/T": "2.28" });
    expect(totals.TOV).toBe(47);
    expect(missing).toEqual([]);
  });

  it("a league without an AST column: assists come from TO and the shown A/T", () => {
    const cats = [{ ...cat("TO", "Turnovers"), scoring: true }, { ...cat("A/T", "Assist/Turnover Ratio"), scoring: true }];
    const { totals, missing } = totalsFromPage(cats, { TO: "47", "A/T": "2.28" });
    expect(totals.AST).toBe(107);
    expect(missing).toEqual([]);
  });

  it("A/T alone, or a ratio that can't be inverted, stays missing", () => {
    const at = { ...cat("A/T", "Assist/Turnover Ratio"), scoring: true };
    expect(totalsFromPage([at], { "A/T": "2.28" }).missing).toEqual(["A/T"]);
    expect(totalsFromPage([{ ...cat("AST", "Assists"), scoring: true }, at], { AST: "5", "A/T": "0" }).missing).toEqual(["A/T"]);
  });

  it("no turnovers yet ('-' A/T with assists) reads as 0 turnovers", () => {
    const cats = [{ ...cat("AST", "Assists"), scoring: true }, { ...cat("A/T", "Assist/Turnover Ratio"), scoring: true }];
    const { totals, missing } = totalsFromPage(cats, { AST: "4", "A/T": "-" });
    expect(totals.TOV).toBe(0);
    expect(missing).toEqual([]);
  });
});
