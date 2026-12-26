import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { run, type MatchupDeps } from "../../src/pages/matchup.js";
import { GAME_FIELDS } from "../../src/shared/matchup.js";

const FIXTURE = readFileSync("test/fixtures/yahoo/matchup.html", "utf8");
const INFO = { kind: "matchup" as const, leagueId: "12345" };
const LINE = GAME_FIELDS.map((f) => ({ FGM: 5, FGA: 10, FTM: 2, FTA: 3, FG3M: 1, PTS: 13, REB: 5, AST: 3, STL: 1, BLK: 1, TOV: 2, GP: 1 } as Record<string, number>)[f] ?? 0);

type Send = MatchupDeps["send"];
const everyoneOneGame: Send = async (req) => ({
  type: "getMatchupInputsResponse",
  players: Object.fromEntries(req.players.map((p) => [p.yahooId, { dates: ["2026-12-10"], games: [LINE], lastPlayedOld: false }])),
  staleSince: null,
});

function deps(over: Partial<MatchupDeps> = {}): MatchupDeps {
  return { send: vi.fn(everyoneOneGame), now: () => Date.parse("2026-12-10T12:00:00Z"), ...over };
}
const at = (query: string) => window.history.replaceState({}, "", `/nba/12345/matchup${query}`);
const totalsTable = () => Array.from(document.querySelectorAll("table")).find((t) => t.querySelector("th")?.textContent?.trim() === "Team")!;
const panel = () => document.querySelector(".hoopradar-matchup-host");
const panelText = (sel: string) => panel()?.shadowRoot?.querySelector(sel)?.textContent ?? null;

beforeEach(() => {
  document.documentElement.innerHTML = FIXTURE;
});
afterEach(() => {
  document.body.innerHTML = "";
});

describe("matchup page module", () => {
  it("on the Totals view, mounts the panel right above Yahoo's totals table and leaves the table alone", async () => {
    at("?date=totals&week=7&mid1=1&mid2=4");
    const before = totalsTable().outerHTML;
    const d = deps();
    await run(INFO, d);
    expect(panel()).not.toBeNull();
    expect(panel()!.nextElementSibling).toBe(totalsTable());
    expect(totalsTable().outerHTML).toBe(before);
    expect(panelText('[data-role="sub"]')).toBe("HoopRadar · Week 7 forecast · L10");
    expect(panel()!.shadowRoot!.querySelectorAll('[data-role="chip"]')).toHaveLength(11);
  });

  it("asks for every rostered player of both teams with the week's dates", async () => {
    at("?date=totals&week=7");
    const d = deps();
    await run(INFO, d);
    const req = vi.mocked(d.send).mock.calls[0]![0];
    expect(req).toMatchObject({ type: "getMatchupInputs", start: "2026-11-30", end: "2026-12-13" });
    expect(req.players).toHaveLength(12 + 17);
    expect(req.players.find((p) => p.name === "Cade Cunningham")).toEqual({ yahooId: "6512", name: "Cade Cunningham", team: "DET" });
  });

  it("fills each team's 9 active slots from active and bench players, and checks Remaining by Yahoo's rule", async () => {
    at("?date=totals&week=7");
    await run(INFO, deps());
    // Everyone has one game on 12/10. Team A: 11 can start (Cade is Out), 9 fit. Team B: 12 can start, 9 fit.
    expect(panel()!.shadowRoot!.querySelector('[data-role="headline"]')!.getAttribute("title")).toContain("9 vs 9 games left");
    // Yahoo's Remaining is capped by the daily slots too: 11 and 12 players can play on 12/10, but only 9 fit each day.
    expect(panelText('[data-role="team-note-left"]')).toBe("Team A games left: ours 9, Yahoo 20");
    expect(panelText('[data-role="team-note-right"]')).toBe("Team B games left: ours 9, Yahoo 21");
  });

  it("a bench player starts when an active player has no game that day", async () => {
    at("?date=totals&week=7");
    const send: Send = async (req) => ({
      type: "getMatchupInputsResponse",
      players: Object.fromEntries(req.players.map((p) => [p.yahooId, { dates: p.name === "Tre Jones" ? ["2026-12-12"] : [], games: [LINE], lastPlayedOld: false }])),
      staleSince: null,
    });
    await run(INFO, deps({ send }));
    expect(panel()!.shadowRoot!.querySelector('[data-role="headline"]')!.getAttribute("title")).toContain("1 vs 0 games left");
  });

  it("notes counted players without data", async () => {
    at("?date=totals&week=7");
    const send: Send = async (req) => {
      const r = await everyoneOneGame(req);
      if (r.type !== "getMatchupInputsResponse") return r;
      r.players["6512"] = null; // Cade is Out anyway, so not counted
      const harper = req.players.find((p) => p.name === "Dylan Harper")!;
      r.players[harper.yahooId] = { dates: ["2026-12-10"], games: [], lastPlayedOld: false };
      return r;
    };
    await run(INFO, deps({ send }));
    const notes = Array.from(panel()!.shadowRoot!.querySelectorAll('[data-role="note"]')).map((n) => n.textContent);
    expect(notes).toContain("1 players without data not counted");
  });

  it("a week reached by Yahoo's week arrows (no date in the address) still gets the panel when Totals is the selected tab", async () => {
    at("?week=7&module=matchup&mid1=1");
    await run(INFO, deps());
    expect(panel()).not.toBeNull();
  });

  it("shows nothing on the Live view (owner's call, 2026-12-11: the panel lives on Totals only)", async () => {
    at("?week=7");
    const tabs = Array.from(document.querySelectorAll("li.Navitem"));
    for (const li of tabs) li.classList.toggle("Selected", li.textContent?.trim() === "Live");
    const d = deps();
    await run(INFO, d);
    expect(panel()).toBeNull();
    expect(d.send).not.toHaveBeenCalled();
  });

  it("a week before its first game still forecasts when Yahoo's totals read '-'", async () => {
    at("?date=totals&week=7");
    for (const row of Array.from(totalsTable().tBodies[0]!.rows)) {
      for (const cell of Array.from(row.cells).slice(1, -1)) cell.querySelector("div")!.textContent = cell === row.cells[1] ? "-/-" : "-";
    }
    await run(INFO, deps());
    expect(panelText('[data-role="headline"]')).toMatch(/^Win \d+%$/);
    expect(panelText('[data-role="week-unavailable"]')).toBeNull();
  });

  it("shows nothing on a single-day tab", async () => {
    at("?week=7&date=2026-12-10&mid1=1&mid2=4");
    const d = deps();
    await run(INFO, d);
    expect(panel()).toBeNull();
    expect(d.send).not.toHaveBeenCalled();
  });

  it("shows nothing for a finished week", async () => {
    at("?date=totals&week=7");
    for (const span of Array.from(document.querySelectorAll("span"))) {
      if (/^\d+$/.test(span.textContent ?? "") && span.nextElementSibling?.textContent === "Remaining") span.textContent = "0";
      if (/^\d+$/.test(span.textContent ?? "") && span.previousElementSibling?.textContent === "Remaining") span.textContent = "0";
    }
    const send: Send = async (req) => ({
      type: "getMatchupInputsResponse",
      players: Object.fromEntries(req.players.map((p) => [p.yahooId, { dates: [], games: [LINE], lastPlayedOld: false }])),
      staleSince: null,
    });
    await run(INFO, deps({ send }));
    expect(panel()).toBeNull();
  });

  it("shows one line when nba.com data can't be loaded", async () => {
    at("?date=totals&week=7");
    await run(INFO, deps({ send: async () => ({ type: "error", code: "UPSTREAM_UNAVAILABLE", message: "503" }) }));
    expect(panelText('[data-role="unavailable"]')).toBe("Forecast unavailable: nba.com data could not be loaded");
  });

  it("shows the stale line when the game logs are old", async () => {
    at("?date=totals&week=7");
    const send: Send = async (req) => ({ ...(await everyoneOneGame(req)), staleSince: Date.parse("2026-12-09T12:00:00Z") }) as never;
    await run(INFO, deps({ send }));
    expect(panelText('[data-role="stale"]')).toBe("Couldn't update. Showing data from Dec 9");
  });

  it("teardown removes the panel", async () => {
    at("?date=totals&week=7");
    const { teardown } = await run(INFO, deps());
    teardown();
    expect(panel()).toBeNull();
  });
});

describe("matchup page loading ring", () => {
  const ring = () => document.querySelector("[data-hoopradar='vs-spinner']");

  it("spins around the vs badge while the forecast loads, and stops when the panel appears", async () => {
    at("?date=totals&week=7&mid1=1&mid2=4");
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const d = deps({ send: vi.fn(async (req) => { await gate; return everyoneOneGame(req); }) });
    const done = run(INFO, d);
    await Promise.resolve();
    expect(ring()).not.toBeNull();
    release();
    await done;
    expect(panel()).not.toBeNull();
    expect(ring()).toBeNull();
  });

  it("stops when the data can't be loaded", async () => {
    at("?date=totals&week=7&mid1=1&mid2=4");
    await run(INFO, deps({ send: vi.fn(async () => { throw new Error("offline"); }) }));
    expect(ring()).toBeNull();
  });

  it("shows no ring on tabs that get no panel", async () => {
    at("?date=2026-12-10&week=7&mid1=1&mid2=4");
    await run(INFO, deps());
    expect(ring()).toBeNull();
  });
});
