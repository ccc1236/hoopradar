import { describe, expect, it, vi } from "vitest";
import { buildMatchupInputs, type MatchupServiceDeps } from "../../src/background/matchupService.js";
import type { GetMatchupInputsRequest } from "../../src/shared/messages.js";
import type { ScheduledGame } from "../../src/shared/matchup.js";

const NOW = Date.parse("2026-12-10T12:00:00Z");
const game = (date: string, home: string, away: string, tip = `${date}T23:00:00Z`): ScheduledGame => ({ gameId: `002${date}${home}`, date, tipoffMs: Date.parse(tip), home, away });
const SCHED = [game("2026-12-10", "SAC", "MIN"), game("2026-12-12", "PHX", "MIN"), game("2026-12-11", "SAC", "LAL")];
const req = (players: GetMatchupInputsRequest["players"]): GetMatchupInputsRequest => ({
  type: "getMatchupInputs", season: "2026-27", start: "2026-11-30", end: "2026-12-13", players,
});
const LINE = [1, 2, 3];

function deps(over: Partial<MatchupServiceDeps> = {}): MatchupServiceDeps {
  let mapping = [{ yahooId: "100", nbaId: 1 }];
  return {
    loadMapping: async () => mapping,
    bootstrap: vi.fn(async (_s: string, players: { yahooId: string }[]) => {
      if (players.some((p) => p.yahooId === "6400")) mapping = [...mapping, { yahooId: "6400", nbaId: 64 }];
    }),
    getSchedule: async () => SCHED,
    getLastGames: async (_s, ids) => ({
      players: Object.fromEntries(ids.filter((id) => id === 1 || id === 64).map((id) => [id, { team: "MIN", games: [LINE] }])),
      staleSince: null,
    }),
    getLastPlayed: async () => ({ date: "2026-12-08T00:00:00", daysAgo: 2, teamGamesSince: 0, old: false }),
    now: () => NOW,
    ...over,
  };
}

describe("buildMatchupInputs", () => {
  it("answers games left, last games and the old flag per Yahoo player", async () => {
    const r = await buildMatchupInputs(req([{ yahooId: "100", name: "A", team: "MIN" }]), deps());
    expect(r).toEqual({ type: "getMatchupInputsResponse", players: { "100": { dates: ["2026-12-10", "2026-12-12"], games: [LINE], lastPlayedOld: false } }, staleSince: null });
  });

  it("bootstraps players missing from the mapping before answering", async () => {
    const d = deps();
    const r = await buildMatchupInputs(req([{ yahooId: "100", name: "A", team: "MIN" }, { yahooId: "6400", name: "Opp", team: "MIN" }]), d);
    expect(d.bootstrap).toHaveBeenCalledWith("2026-27", [{ yahooId: "6400", name: "Opp", team: "MIN" }]);
    expect(r.players["6400"]!.dates).toHaveLength(2);
  });

  it("does not bootstrap when everyone is mapped", async () => {
    const d = deps();
    await buildMatchupInputs(req([{ yahooId: "100", name: "A", team: "MIN" }]), d);
    expect(d.bootstrap).not.toHaveBeenCalled();
  });

  it("uses Yahoo's team, so a player traded but not yet debuted follows his new team", async () => {
    // His newest game log says MIN (2 games left); Yahoo already lists him on LAL (1 game left).
    const r = await buildMatchupInputs(req([{ yahooId: "100", name: "A", team: "LAL" }]), deps());
    expect(r.players["100"]!.dates).toEqual(["2026-12-11"]);
  });

  it("falls back to the game-log team when Yahoo's abbreviation isn't an NBA tricode", async () => {
    const r = await buildMatchupInputs(req([{ yahooId: "100", name: "A", team: "XX" }]), deps());
    expect(r.players["100"]!.dates).toHaveLength(2);
  });

  it("a mapped player with no games yet uses Yahoo's team and has no lines", async () => {
    const d = deps({ getLastGames: async () => ({ players: {}, staleSince: null }) });
    const r = await buildMatchupInputs(req([{ yahooId: "100", name: "A", team: "SAC" }]), d);
    expect(r.players["100"]).toEqual({ dates: ["2026-12-10", "2026-12-11"], games: [], lastPlayedOld: false });
  });

  it("a player still unmapped comes back as null, and a failed bootstrap doesn't sink the rest", async () => {
    const d = deps({ bootstrap: vi.fn(async () => { throw new Error("blocked"); }) });
    const r = await buildMatchupInputs(req([{ yahooId: "100", name: "A", team: "MIN" }, { yahooId: "999", name: "X", team: "LAL" }]), d);
    expect(r.players["999"]).toBeNull();
    expect(r.players["100"]).not.toBeNull();
  });

  it("marks a player missing for weeks", async () => {
    const d = deps({ getLastPlayed: async () => ({ date: "2026-11-01T00:00:00", daysAgo: 39, teamGamesSince: 18, old: true }) });
    const r = await buildMatchupInputs(req([{ yahooId: "100", name: "A", team: "MIN" }]), d);
    expect(r.players["100"]!.lastPlayedOld).toBe(true);
  });

  it("passes on staleSince from the last games", async () => {
    const d = deps({ getLastGames: async () => ({ players: { 1: { team: "MIN", games: [LINE] } }, staleSince: 123 }) });
    expect((await buildMatchupInputs(req([{ yahooId: "100", name: "A", team: "MIN" }]), d)).staleSince).toBe(123);
  });
});
