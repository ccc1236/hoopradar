import type { PerModeKey, PlayerStatRow } from "../shared/types.js";
import type { LastPlayed } from "../shared/lastPlayed.js";
import { PER_MODES } from "../shared/perModes.js";
import { WINDOWS } from "../shared/windows.js";
import { RateLimitedError, UpstreamUnavailableError } from "./nbaClient.js";
import type { GameLogRow } from "./nbaGameLogs.js";
import { buildLastGames, buildLastPlayed, buildOwnWindowRows, joinGameLogs } from "./ownWindows.js";
import { GAME_FIELDS, type LastGames } from "../shared/matchup.js";

const FRESH_MS = 6 * 60 * 60 * 1000;
/** Before the season starts the logs are empty; recheck hourly so opening night is picked up. */
const EMPTY_FRESH_MS = 60 * 60 * 1000;
/** After a failed download, don't try again for this long: a hover or filter change must not hammer nba.com. */
const RETRY_AFTER_MS = 5 * 60 * 1000;
/** Saved rows have no age limit, and the cache deletes on expiry, so freshness is judged here. */
const KEEP_MS = 10 * 365 * 24 * 60 * 60 * 1000;

export interface OwnWindowsResult {
  rows: PlayerStatRow[];
  /** When the rows were downloaded, if a newer download failed. Null when current. */
  staleSince: number | null;
}

export interface OwnWindowsStore {
  getRows(season: string, n: number, perMode: PerModeKey, forceFresh?: boolean): Promise<OwnWindowsResult>;
  getLastPlayed(season: string, nbaId: number): Promise<LastPlayed | null>;
  /** Each asked player's last 10 games (players with no games are left out). */
  getLastGames(season: string, nbaIds: number[]): Promise<LastGamesResult>;
}

export interface LastGamesResult {
  players: Record<number, LastGames>;
  /** When the games were downloaded, if a newer download failed. Null when current. */
  staleSince: number | null;
}

/** The forecast replays each player's last 10 games (owner's choice, 2026-12-10). */
const LAST_GAMES_N = 10;

export interface OwnWindowsStoreDeps {
  cache: {
    get<T>(key: string): Promise<T | null>;
    set<T>(key: string, value: T, ttlMs?: number): Promise<void>;
  };
  fetchLogs: (season: string, measure: "Base" | "Advanced") => Promise<GameLogRow[]>;
  /** nba.com refused us (403/429): trigger the throttle cooldown. */
  onBlocked: () => void;
  now?: () => number;
}

interface Saved {
  fetchedAt: number;
  rows: Record<string, PlayerStatRow[]>;
  lastPlayed: Record<number, LastPlayed>;
  /** Missing in entries saved before the matchup forecast; such entries count as not fresh. */
  last10?: Record<number, LastGames>;
  /** GAME_FIELDS when last10 was built; a different list counts as not fresh. */
  lastGamesFields?: string;
}

const FIELDS_KEY = GAME_FIELDS.join(",");

const slot = (n: number, perMode: PerModeKey): string => `${n}:${perMode}`;
const isEmpty = (s: Saved): boolean => Object.keys(s.rows).length === 0;

/**
 * L5/L10 as each player's own last games, calculated from one league-wide game
 * log download. Keys start "own:" so they never collide with the "lps:"
 * LastNGames entries: a rollback to an older version refetches instead of
 * showing these rows under team-window logic.
 */
export function createOwnWindowsStore(deps: OwnWindowsStoreDeps): OwnWindowsStore {
  const now = deps.now ?? Date.now;
  const inFlight = new Map<string, Promise<Saved>>();
  const lastFailure = new Map<string, { at: number; error: unknown }>();
  const keyFor = (season: string): string => `own:v1:${season}`;

  async function download(season: string, saved: Saved | null): Promise<Saved> {
    // One after the other: if nba.com refuses Base, Advanced must never go out.
    const base = await deps.fetchLogs(season, "Base");
    const adv = await deps.fetchLogs(season, "Advanced");
    // One measure with rows and not the other is a broken response, not an empty season.
    if ((base.length === 0) !== (adv.length === 0)) throw new UpstreamUnavailableError(200);
    if (base.length === 0) {
      // Mid-season an empty answer is a bad response, so saved rows must read as stale.
      if (saved && !isEmpty(saved)) throw new UpstreamUnavailableError(200);
      const empty: Saved = { fetchedAt: now(), rows: {}, lastPlayed: {}, last10: {}, lastGamesFields: FIELDS_KEY };
      await deps.cache.set(keyFor(season), empty, KEEP_MS);
      return empty;
    }
    const games = joinGameLogs(base, adv);
    const rows: Saved["rows"] = {};
    for (const w of WINDOWS) {
      if (w.lastNGames === 0) continue;
      for (const m of PER_MODES) rows[slot(w.lastNGames, m.key)] = buildOwnWindowRows(games, w.lastNGames, m.key);
    }
    const next: Saved = {
      fetchedAt: now(),
      rows,
      lastPlayed: buildLastPlayed(games, now()),
      last10: buildLastGames(games, LAST_GAMES_N),
      lastGamesFields: FIELDS_KEY,
    };
    await deps.cache.set(keyFor(season), next, KEEP_MS);
    return next;
  }

  /** Concurrent callers (table plus radar card) share one download. */
  function shared(season: string, saved: Saved | null): Promise<Saved> {
    const running = inFlight.get(season);
    if (running) return running;
    const p = download(season, saved).finally(() => inFlight.delete(season));
    inFlight.set(season, p);
    return p;
  }

  /** The saved download, refreshed when old; on a failed refresh the saved copy with its date. */
  async function current(season: string, forceFresh?: boolean): Promise<{ saved: Saved; staleSince: number | null }> {
    const saved = await deps.cache.get<Saved>(keyFor(season));
    const lifetime = saved && isEmpty(saved) ? EMPTY_FRESH_MS : FRESH_MS;
    if (saved && saved.last10 && saved.lastGamesFields === FIELDS_KEY && !forceFresh && now() - saved.fetchedAt <= lifetime) {
      return { saved, staleSince: null };
    }
    const fallBack = (e: unknown): { saved: Saved; staleSince: number | null } => {
      if (saved && !isEmpty(saved)) return { saved, staleSince: saved.fetchedAt };
      throw e;
    };
    const failed = lastFailure.get(season);
    if (failed && !forceFresh && now() - failed.at <= RETRY_AFTER_MS) return fallBack(failed.error);
    try {
      const fresh = await shared(season, saved);
      lastFailure.delete(season);
      return { saved: fresh, staleSince: null };
    } catch (e) {
      lastFailure.set(season, { at: now(), error: e });
      if (e instanceof RateLimitedError) deps.onBlocked();
      return fallBack(e);
    }
  }

  return {
    async getRows(season, n, perMode, forceFresh) {
      const { saved, staleSince } = await current(season, forceFresh);
      return { rows: saved.rows[slot(n, perMode)] ?? [], staleSince };
    },

    async getLastGames(season, nbaIds) {
      const { saved, staleSince } = await current(season);
      const players: Record<number, LastGames> = {};
      for (const id of nbaIds) {
        const p = saved.last10?.[id];
        if (p) players[id] = p;
      }
      return { players, staleSince };
    },

    async getLastPlayed(season, nbaId) {
      const saved = await deps.cache.get<Saved>(keyFor(season));
      return saved?.lastPlayed[nbaId] ?? null;
    },
  };
}
