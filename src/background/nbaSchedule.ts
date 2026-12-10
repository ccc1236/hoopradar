import type { ScheduledGame } from "../shared/matchup.js";
import { RateLimitedError, UpstreamUnavailableError } from "./nbaClient.js";

export type { ScheduledGame };

/**
 * The season schedule from the stats API, on a host the extension already has
 * permission for. nba.com's CDN serves the same file, but a new host
 * permission would disable the extension for existing users on update.
 */
export const scheduleUrl = (season: string): string =>
  `https://stats.nba.com/stats/scheduleleaguev2?LeagueID=00&Season=${encodeURIComponent(season)}`;

/**
 * One schedule request. Like the other nba.com requests, no network or a server
 * error is an outage (UpstreamUnavailableError) and 403 or 429 is a block
 * (RateLimitedError), so the handler reports it plainly instead of as an
 * unknown error.
 */
export async function fetchScheduleJson(url: string, fetchImpl: typeof fetch = fetch): Promise<unknown> {
  let res: Response;
  try {
    res = await fetchImpl(url, { signal: AbortSignal.timeout(30_000) });
  } catch {
    throw new UpstreamUnavailableError(0);
  }
  if (res.status === 403 || res.status === 429) throw new RateLimitedError();
  if (!res.ok) throw new UpstreamUnavailableError(res.status);
  try {
    return await res.json();
  } catch {
    throw new UpstreamUnavailableError(res.status);
  }
}

const FRESH_MS = 24 * 60 * 60 * 1000;
/** Saved copies have no age limit; freshness is judged here from fetchedAt. */
const KEEP_MS = 10 * 365 * 24 * 60 * 60 * 1000;
/** Regular-season game ids start "002". Preseason, the NBA Cup final (006) and playoffs don't count in fantasy. */
const REGULAR_SEASON = /^002\d{7}$/;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const tricode = (team: unknown): string | null =>
  isObj(team) && typeof team.teamTricode === "string" && team.teamTricode !== "" ? team.teamTricode : null;

function parseGame(g: unknown): ScheduledGame | null {
  if (!isObj(g)) return null;
  const { gameId, gameDateEst, gameDateTimeUTC } = g;
  if (typeof gameId !== "string" || !REGULAR_SEASON.test(gameId)) return null;
  if (typeof gameDateEst !== "string" || typeof gameDateTimeUTC !== "string") return null;
  const tipoffMs = Date.parse(gameDateTimeUTC);
  const home = tricode(g.homeTeam);
  const away = tricode(g.awayTeam);
  if (Number.isNaN(tipoffMs) || !home || !away || !/^\d{4}-\d{2}-\d{2}/.test(gameDateEst)) return null;
  return { gameId, date: gameDateEst.slice(0, 10), tipoffMs, home, away };
}

/** nba.com's season schedule (`leagueSchedule.gameDates[].games[]`), regular-season games only. */
export function parseSchedule(json: unknown): ScheduledGame[] {
  if (!isObj(json) || !isObj(json.leagueSchedule) || !Array.isArray(json.leagueSchedule.gameDates)) return [];
  const out: ScheduledGame[] = [];
  for (const day of json.leagueSchedule.gameDates) {
    if (!isObj(day) || !Array.isArray(day.games)) continue;
    for (const g of day.games) {
      const game = parseGame(g);
      if (game) out.push(game);
    }
  }
  return out;
}

export interface ScheduleStoreDeps {
  cache: {
    get<T>(key: string): Promise<T | null>;
    set<T>(key: string, value: T, ttlMs?: number): Promise<void>;
  };
  fetchJson: (url: string) => Promise<unknown>;
  url: (season: string) => string;
  now?: () => number;
}

interface Saved {
  fetchedAt: number;
  games: ScheduledGame[];
}

export interface ScheduleStore {
  getGames(season: string): Promise<ScheduledGame[]>;
}

/** The season schedule, refreshed daily so postponements are picked up; a failed refresh keeps the saved copy. */
export function createScheduleStore(deps: ScheduleStoreDeps): ScheduleStore {
  const now = deps.now ?? Date.now;
  const inFlight = new Map<string, Promise<ScheduledGame[]>>();
  const keyFor = (season: string): string => `sched:v1:${season}`;

  async function load(season: string): Promise<ScheduledGame[]> {
    const saved = await deps.cache.get<Saved>(keyFor(season));
    if (saved && now() - saved.fetchedAt < FRESH_MS) return saved.games;
    try {
      const games = parseSchedule(await deps.fetchJson(deps.url(season)));
      if (games.length === 0) throw new Error("schedule response had no games");
      await deps.cache.set<Saved>(keyFor(season), { fetchedAt: now(), games }, KEEP_MS);
      return games;
    } catch (e) {
      if (saved) return saved.games;
      throw e;
    }
  }

  return {
    getGames(season) {
      const running = inFlight.get(season);
      if (running) return running;
      const p = load(season).finally(() => inFlight.delete(season));
      inFlight.set(season, p);
      return p;
    },
  };
}
