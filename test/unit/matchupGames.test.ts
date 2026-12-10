import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { parseSchedule } from "../../src/background/nbaSchedule.js";
import { canStart, checksumNote, gameDatesLeft, yahooCounts } from "../../src/shared/matchupGames.js";
import type { MatchupPlayer } from "../../src/content/matchupPage.js";

// Sample: MIN at SAC 12/10 (tip 03:00Z on 12/11), MIN at PHX 12/12; DET at PHI 12/10 (tip 00:00Z on 12/11).
const sched = parseSchedule(JSON.parse(readFileSync("test/fixtures/nba/schedule-sample.json", "utf8")));
const WEEK = ["2026-11-30", "2026-12-13"] as const;
const at = (iso: string): number => Date.parse(iso);
const p = (o: Partial<MatchupPlayer>): MatchupPlayer => ({ yahooId: "1", name: "X", yahooTeam: "MIN", positions: ["PG"], slot: "PG", status: null, ...o });

describe("gameDatesLeft", () => {
  it("counts a team's games inside the week that have not tipped off", () => {
    expect(gameDatesLeft(sched, "MIN", ...WEEK, at("2026-12-10T12:00:00Z"))).toHaveLength(2);
    expect(gameDatesLeft(sched, "DET", ...WEEK, at("2026-12-10T12:00:00Z"))).toHaveLength(1);
    expect(gameDatesLeft(sched, "BOS", ...WEEK, at("2026-12-10T12:00:00Z"))).toHaveLength(0); // only the Cup final, which is left out
  });

  it("returns the Eastern game dates", () => {
    expect(gameDatesLeft(sched, "MIN", ...WEEK, at("2026-12-10T12:00:00Z"))).toEqual(["2026-12-10", "2026-12-12"]);
  });

  it("today's game already started does not count; tonight's later game does", () => {
    const now = at("2026-12-11T01:00:00Z"); // DET tipped at 00:00Z, MIN tips at 03:00Z
    expect(gameDatesLeft(sched, "DET", ...WEEK, now)).toHaveLength(0);
    expect(gameDatesLeft(sched, "MIN", ...WEEK, now)).toHaveLength(2);
  });

  it("games after the week's last day do not count", () => {
    expect(gameDatesLeft(sched, "MIN", "2026-11-30", "2026-12-11", at("2026-12-10T12:00:00Z"))).toHaveLength(1);
  });
});

describe("canStart", () => {
  it("active and bench players can start; IL, IL+, removed, Out and long-absent players can't", () => {
    expect(canStart(p({ slot: "PG" }), false)).toBe(true);
    expect(canStart(p({ slot: "BN" }), false)).toBe(true);
    for (const slot of ["IL", "IL+", "--"]) expect(canStart(p({ slot }), false), slot).toBe(false);
    expect(canStart(p({ slot: "BN", status: "O" }), false)).toBe(false);
    expect(canStart(p({ slot: "PG", status: "GTD" }), false)).toBe(true);
    expect(canStart(p({ slot: "PG" }), true)).toBe(false);
  });
});

describe("yahooCounts", () => {
  it("Yahoo's Remaining counts every rostered player except IL, IL+, removed and Out", () => {
    expect(yahooCounts(p({ slot: "BN" }))).toBe(true);
    expect(yahooCounts(p({ slot: "PG", status: "GTD" }))).toBe(true);
    expect(yahooCounts(p({ slot: "PG", status: "O" }))).toBe(false);
    for (const slot of ["IL", "IL+", "--"]) expect(yahooCounts(p({ slot })), slot).toBe(false);
  });
});

describe("checksumNote", () => {
  it("only when the counts differ and Yahoo's number is known", () => {
    expect(checksumNote("Team A", 20, 20)).toBeNull();
    expect(checksumNote("Team A", 19, null)).toBeNull();
    expect(checksumNote("Team A", 19, 20)).toBe("Team A games left: ours 19, Yahoo 20");
  });

  it("when ours is higher, a benched player with a game could still be moved in", () => {
    expect(checksumNote("Team A", 19, 18)).toBe("Team A: 1 more game if a benched player is moved in");
    expect(checksumNote("Team A", 21, 18)).toBe("Team A: 3 more games if benched players are moved in");
  });
});
