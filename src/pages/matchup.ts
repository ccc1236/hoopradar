// Matchups page module: the forecast panel above Yahoo's team totals table.
//
// Yahoo's Totals view (?date=totals) has the week so far. The Live view (no
// date) shows only today's games in its totals table, so there the Totals view
// is loaded in the background (same Yahoo origin) and read instead. Single-day
// tabs show that day's lineup, so they get no panel.

import { findTotalsTable, readMatchupPage, type MatchupPage, type MatchupTeam } from "../content/matchupPage.js";
import { createMatchupPanel, type PanelView } from "../ui/matchup-panel.js";
import { ensureRadarFonts } from "../ui/radar-fonts.js";
import { currentSeason } from "../background/season.js";
import { totalsFromPage } from "../shared/matchupCategories.js";
import { canStart, checksumNote, yahooCounts } from "../shared/matchupGames.js";
import { planStarts, type LineupCandidate } from "../shared/matchupLineup.js";
import { GAME_FIELDS } from "../shared/matchup.js";
import { seedFrom, simulateMatchup, type SimSide } from "../shared/matchupSim.js";
import { updatedText } from "./statusText.js";
import type { ErrorResponse, GetMatchupInputsRequest, GetMatchupInputsResponse } from "../shared/messages.js";
import type { PageInfo } from "../content/pageDetect.js";
import { log } from "../shared/logger.js";

export interface MatchupDeps {
  send(req: GetMatchupInputsRequest): Promise<GetMatchupInputsResponse | ErrorResponse>;
  fetchHtml(url: string): Promise<string>;
  now(): number;
}

const defaultDeps: MatchupDeps = {
  send: async (req) => (await chrome.runtime.sendMessage(req)) as GetMatchupInputsResponse | ErrorResponse,
  fetchHtml: async (url) => {
    const res = await fetch(url, { credentials: "include" });
    if (!res.ok) throw new Error(`Totals view HTTP ${res.status}`);
    return res.text();
  },
  now: Date.now,
};

const localDate = (ms: number): string => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** The page with the week's totals: this one on Totals, the background-loaded Totals view on Live. */
async function loadTotalsPage(deps: MatchupDeps): Promise<MatchupPage | null> {
  const date = new URL(location.href).searchParams.get("date");
  if (date === "totals") return readMatchupPage(document);
  const href = document.querySelector('a[href*="matchup?"][href*="date=totals"]')?.getAttribute("href");
  if (!href) return null;
  const html = await deps.fetchHtml(new URL(href, location.href).href);
  return readMatchupPage(new DOMParser().parseFromString(html, "text/html"));
}

interface SideBuild {
  side: SimSide;
  /** Games the forecast plays: starts after the daily slot fill. */
  gamesLeft: number;
  /** Games left by Yahoo's rule (whole roster but IL, removed and Out, capped by the daily slots), for the check against "Remaining". */
  yahooGamesLeft: number;
  withoutData: number;
}

const MIN_AT = GAME_FIELDS.indexOf("MIN");

function buildSide(team: MatchupTeam, page: MatchupPage, inputs: GetMatchupInputsResponse["players"]): SideBuild {
  const { totals } = totalsFromPage(page.categories, team.totals);
  const candidates: (LineupCandidate & { games: number[][] })[] = [];
  const yahooCandidates: LineupCandidate[] = [];
  let withoutData = 0;
  for (const p of team.players) {
    const data = inputs[p.yahooId];
    if (data && yahooCounts(p)) yahooCandidates.push({ id: p.yahooId, positions: p.positions, dates: data.dates, value: 0 });
    if (!canStart(p, data?.lastPlayedOld ?? false)) continue;
    if (!data || data.games.length === 0) {
      if (!data || data.dates.length > 0) withoutData++;
      continue;
    }
    // Who starts on a crowded day: L10 minutes per game, which favours no category.
    const value = data.games.reduce((t, g) => t + (g[MIN_AT] ?? 0), 0) / data.games.length;
    candidates.push({ id: p.yahooId, positions: p.positions, dates: data.dates, value, games: data.games });
  }
  const starts = planStarts(candidates, team.slots);
  // Yahoo's Remaining is the games that fit the daily slots, so the check applies the same cap.
  const yahooGamesLeft = Object.values(planStarts(yahooCandidates, team.slots)).reduce((t, n) => t + n, 0);
  const players = candidates.map((c) => ({ games: c.games, gamesLeft: starts[c.id] ?? 0 }));
  const gamesLeft = players.reduce((t, p) => t + p.gamesLeft, 0);
  return { side: { totals, players }, gamesLeft, yahooGamesLeft, withoutData };
}

/** The forecast view, or null when neither side has games left (a finished week). */
function buildView(page: MatchupPage, resp: GetMatchupInputsResponse, leagueId: string, now: number): PanelView | null {
  const [a, b] = [buildSide(page.teams[0], page, resp.players), buildSide(page.teams[1], page, resp.players)];
  const yahooDone = page.teams.every((t) => !t.remaining);
  if (a.yahooGamesLeft === 0 && b.yahooGamesLeft === 0 && yahooDone) return null;

  const missing = new Set([
    ...totalsFromPage(page.categories, page.teams[0].totals).missing,
    ...totalsFromPage(page.categories, page.teams[1].totals).missing,
  ]);
  const scoring = page.categories.filter((c) => c.scoring).map((c) => ({ ...c, unsupported: missing.has(c.label) }));
  const result = simulateMatchup(scoring, a.side, b.side, { seed: seedFrom(`${leagueId}:${page.week}:${localDate(now)}`) });

  const teamNotes: [string | null, string | null] = [
    checksumNote(page.teams[0].name, a.yahooGamesLeft, page.teams[0].remaining),
    checksumNote(page.teams[1].name, b.yahooGamesLeft, page.teams[1].remaining),
  ];
  const notes: string[] = [];
  const withoutData = a.withoutData + b.withoutData;
  if (withoutData > 0) notes.push(`${withoutData} players without data not counted`);

  return {
    week: page.week,
    result,
    gamesLeft: [a.gamesLeft, b.gamesLeft],
    teamNotes,
    notes,
    stale: resp.staleSince === null ? null : updatedText({ staleSince: resp.staleSince }, new Date(now)),
  };
}

export async function run(info: PageInfo, deps: MatchupDeps = defaultDeps): Promise<{ teardown: () => void }> {
  let host: HTMLElement | null = null;
  let torn = false;
  const teardown = (): void => {
    torn = true;
    host?.remove();
    host = null;
  };

  const date = new URL(location.href).searchParams.get("date");
  const anchor = findTotalsTable(document);
  if ((date !== null && date !== "totals") || !anchor) return { teardown };

  const mount = (view: PanelView): void => {
    if (torn) return;
    ensureRadarFonts();
    host = createMatchupPanel(view);
    anchor.parentElement?.insertBefore(host, anchor);
  };

  let page: MatchupPage | null = null;
  try {
    page = await loadTotalsPage(deps);
  } catch (e) {
    log.warn("matchup: Totals view failed", e);
  }
  if (!page) {
    mount({ week: 0, unavailable: "the Matchups page could not be read" });
    return { teardown };
  }

  const players = page.teams.flatMap((t) => t.players).map((p) => ({ yahooId: p.yahooId, name: p.name, team: p.yahooTeam }));
  let resp: GetMatchupInputsResponse | ErrorResponse;
  try {
    resp = await deps.send({ type: "getMatchupInputs", season: currentSeason(new Date(deps.now())), start: page.start, end: page.end, players });
  } catch (e) {
    log.warn("matchup: inputs failed", e);
    resp = { type: "error", code: "UNKNOWN", message: String(e) };
  }
  if (resp.type !== "getMatchupInputsResponse") {
    mount({ week: page.week, unavailable: "nba.com data could not be loaded" });
    return { teardown };
  }

  const view = buildView(page, resp, info.leagueId ?? "", deps.now());
  if (view) mount(view);
  return { teardown };
}
