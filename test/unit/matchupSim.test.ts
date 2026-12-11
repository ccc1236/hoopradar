import { describe, expect, it } from "vitest";
import { seedFrom, simulateMatchup, type SimSide } from "../../src/shared/matchupSim.js";
import { emptyTotals, type Totals } from "../../src/shared/matchupCategories.js";
import { GAME_FIELDS, type GameLine } from "../../src/shared/matchup.js";

const C = {
  PTS: { label: "PTS", title: "Points Scored" },
  REB: { label: "REB", title: "Total Rebounds" },
  AST: { label: "AST", title: "Assists" },
  FG: { label: "FG%", title: "Field Goal Percentage" },
  TO: { label: "TO", title: "Turnovers" },
  DD: { label: "DD", title: "Double-Doubles" },
  GS: { label: "GS", title: "Games Started" },
};
const line = (v: Partial<Totals>): GameLine => GAME_FIELDS.map((f) => v[f] ?? (f === "GP" ? 1 : 0));
const totals = (v: Partial<Totals>): Totals => ({ ...emptyTotals(), ...v });
const side = (t: Partial<Totals>, players: SimSide["players"]): SimSide => ({ totals: totals(t), players });
const spread = (): SimSide["players"] => [
  { games: [line({ PTS: 10, REB: 4, AST: 2 }), line({ PTS: 30, REB: 12, AST: 9 }), line({ PTS: 20, REB: 8, AST: 5 })], gamesLeft: 3 },
  { games: [line({ PTS: 5, REB: 10, AST: 1 }), line({ PTS: 25, REB: 2, AST: 7 })], gamesLeft: 2 },
];

describe("simulateMatchup", () => {
  it("is deterministic for a seed", () => {
    const a = side({ PTS: 100 }, spread());
    const b = side({ PTS: 110 }, spread());
    expect(simulateMatchup([C.PTS, C.REB], a, b, { seed: 7 })).toEqual(simulateMatchup([C.PTS, C.REB], a, b, { seed: 7 }));
  });

  it("a category nobody can move is decided by current totals", () => {
    const r = simulateMatchup([C.PTS], side({ PTS: 700 }, []), side({ PTS: 500 }, []));
    expect(r.categories[0]).toMatchObject({ label: "PTS", win: 1, tie: 0, loss: 0 });
    expect(simulateMatchup([C.TO], side({ TOV: 60 }, []), side({ TOV: 50 }, [])).categories[0]!.loss).toBe(1);
  });

  it("level totals with no games left are a tie, not a win", () => {
    expect(simulateMatchup([C.PTS], side({ PTS: 500 }, []), side({ PTS: 500 }, [])).categories[0]!.tie).toBe(1);
  });

  it("identical teams are close to even", () => {
    const r = simulateMatchup([C.PTS, C.REB, C.AST], side({}, spread()), side({}, spread()), { runs: 10000, seed: 3 });
    expect(r.week!.win).toBeGreaterThan(0.3);
    expect(r.week!.win).toBeLessThan(0.5);
    expect(Math.abs(r.week!.win - r.week!.loss)).toBeLessThan(0.05);
  });

  it("a future week with zero totals still forecasts from games left", () => {
    const r = simulateMatchup(
      [C.PTS],
      side({}, [{ games: [line({ PTS: 30 })], gamesLeft: 3 }]),
      side({}, [{ games: [line({ PTS: 10 })], gamesLeft: 3 }]),
    );
    expect(r.categories[0]!.win).toBe(1);
  });

  it("percentages come from summed makes and attempts", () => {
    // Left: 50% on 100 shots already; right: 60% on 10 shots, then one 0-for-40 game.
    const r = simulateMatchup(
      [C.FG],
      side({ FGM: 50, FGA: 100 }, []),
      side({ FGM: 6, FGA: 10 }, [{ games: [line({ FGM: 0, FGA: 40 })], gamesLeft: 1 }]),
    );
    expect(r.categories[0]!.win).toBe(1);
  });

  it("week score: more categories won than lost wins; level is a draw", () => {
    // PTS won, REB lost, AST tied: 1-1-1 is a draw every time.
    const r = simulateMatchup([C.PTS, C.REB, C.AST], side({ PTS: 10, REB: 1, AST: 5 }, []), side({ PTS: 1, REB: 10, AST: 5 }, []));
    expect(r.week).toEqual({ win: 0, draw: 1, loss: 0 });
    expect(r.mostLikely).toEqual({ w: 1, l: 1, t: 1, share: 1 });
    const won = simulateMatchup([C.PTS, C.REB], side({ PTS: 10, REB: 10 }, []), side({ PTS: 1, REB: 1 }, []));
    expect(won.week).toEqual({ win: 1, draw: 0, loss: 0 });
    expect(won.mostLikely).toEqual({ w: 2, l: 0, t: 0, share: 1 });
  });

  it("top scores: the 5 most frequent, most frequent first, led by the most likely score", () => {
    // PTS swings on a coin-flip game; REB, AST, ST, BLK, TO and FG3M always split the same way.
    const coin = [line({ PTS: 0 }), line({ PTS: 20 })];
    const cats = [C.PTS, C.REB, C.AST];
    const r = simulateMatchup(cats, side({ PTS: 10, REB: 10, AST: 1 }, [{ games: coin, gamesLeft: 1 }]), side({ PTS: 20, REB: 1, AST: 10 }, []), { runs: 2000, seed: 3 });
    expect(r.topScores.length).toBeGreaterThan(1);
    expect(r.topScores.length).toBeLessThanOrEqual(5);
    expect(r.topScores[0]).toEqual(r.mostLikely);
    for (let i = 1; i < r.topScores.length; i++) expect(r.topScores[i]!.share).toBeLessThanOrEqual(r.topScores[i - 1]!.share);
    expect(r.topScores.reduce((t, s) => t + s.share, 0)).toBeCloseTo(1, 5);
  });

  it("double-doubles and GP add up from replayed games", () => {
    const r = simulateMatchup(
      [C.DD],
      side({ DD2: 2 }, [{ games: [line({ DD2: 1 })], gamesLeft: 2 }]),
      side({ DD2: 3 }, []),
    );
    expect(r.categories[0]!.win).toBe(1); // 4 vs 3
  });

  it("an unsupported category blanks the week and is marked", () => {
    const r = simulateMatchup([C.PTS, C.GS], side({ PTS: 10 }, []), side({ PTS: 1 }, []));
    expect(r.week).toBeNull();
    expect(r.mostLikely).toBeNull();
    expect(r.topScores).toEqual([]);
    expect(r.categories[1]).toMatchObject({ label: "GS", supported: false });
    expect(r.categories[0]).toMatchObject({ label: "PTS", supported: true, win: 1 });
  });

  it("a category the caller marks unsupported is treated like an unknown one", () => {
    const r = simulateMatchup([C.PTS, { ...C.FG, unsupported: true }], side({ PTS: 10 }, []), side({ PTS: 1 }, []));
    expect(r.categories[1]).toMatchObject({ label: "FG%", supported: false });
    expect(r.week).toBeNull();
  });

  it("a player with no games to replay is skipped rather than crashing", () => {
    const r = simulateMatchup([C.PTS], side({ PTS: 10 }, [{ games: [], gamesLeft: 3 }]), side({ PTS: 1 }, []));
    expect(r.categories[0]!.win).toBe(1);
  });

  it("10,000 runs over two full rosters finish in under a second", () => {
    const roster = (): SimSide["players"] =>
      Array.from({ length: 10 }, (_, i) => ({
        games: Array.from({ length: 10 }, (_, g) => line({ FGM: 5 + g, FGA: 12 + i, PTS: 10 + g + i, REB: g, AST: i, TOV: 2 })),
        gamesLeft: 4,
      }));
    const cats = [C.FG, C.PTS, C.REB, C.AST, C.TO, C.DD];
    const t0 = performance.now();
    simulateMatchup(cats, side({}, roster()), side({}, roster()), { runs: 10000 });
    expect(performance.now() - t0).toBeLessThan(1000);
  });
});

describe("seedFrom", () => {
  it("is stable and differs by input", () => {
    expect(seedFrom("623:7:2026-12-10")).toBe(seedFrom("623:7:2026-12-10"));
    expect(seedFrom("623:7:2026-12-10")).not.toBe(seedFrom("623:7:2026-12-11"));
    expect(Number.isInteger(seedFrom("x"))).toBe(true);
  });
});
