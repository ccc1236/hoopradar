import { Cache } from "./cache.js";
import { Throttle, ThrottledError } from "./throttle.js";
import { fetchLeagueDashPlayerStats, RateLimitedError, UpstreamUnavailableError } from "./nbaClient.js";
import { loadMapping, saveMapping } from "./playerMapping.js";
import { bootstrapPlayers } from "./mappingService.js";
import { currentSeason } from "./season.js";
import { mergeBaseAndAdvanced } from "./mergeStats.js";
import { windowByKey } from "../shared/windows.js";
import { ADVANCED_COLUMNS, BASE_OVERRIDE_COLUMNS } from "../shared/columns.js";
import {
  isGetPlayerStatsRequest,
  isBootstrapPlayersRequest,
  isGetSettingsRequest,
  isSaveSettingsRequest,
  isGetSpiderDataRequest,
  isGetMatchupInputsRequest,
  type BootstrapPlayersRequest,
  type BootstrapPlayersResponse,
  type ErrorResponse,
  type GetPlayerStatsRequest,
  type GetPlayerStatsResponse,
  type GetSettingsResponse,
  type MessageResponse as MsgResponse,
  type SaveSettingsRequest,
  type SaveSettingsResponse,
  type GetSpiderDataRequest,
  type GetSpiderDataResponse,
  type GetMatchupInputsRequest,
  type GetMatchupInputsResponse,
} from "../shared/messages.js";
import { loadSettings, saveSettings } from "../shared/settings.js";
import type { PlayerStatRow, WindowKey, PerModeKey, YahooPlayerId } from "../shared/types.js";
import { buildSpiderData } from "./spiderService.js";
import { buildShadingPayload } from "./shadingBaseline.js";
import { fetchPlayerGameLogs } from "./nbaGameLogs.js";
import { createOwnWindowsStore, type OwnWindowsResult } from "./ownWindowsStore.js";
import { createScheduleStore, scheduleUrl } from "./nbaSchedule.js";
import { buildMatchupInputs } from "./matchupService.js";
import { log } from "../shared/logger.js";

const cache = new Cache({ dbName: "hoopradar", defaultTtlMs: 6 * 60 * 60 * 1000 });
const throttle = new Throttle({ intervalMs: 1100, cooldownMs: 60_000 });

const ownWindows = createOwnWindowsStore({
  cache,
  fetchLogs: (season, measure) => throttle.run(() => fetchPlayerGameLogs(season, measure)),
  onBlocked: () => throttle.triggerCooldown(),
});

// The season schedule: one small stats API request a day, through the same throttle as the rest.
const schedule = createScheduleStore({
  cache,
  url: scheduleUrl,
  fetchJson: (url) =>
    throttle.run(async () => {
      const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
      if (res.status === 403 || res.status === 429) throw new RateLimitedError();
      if (!res.ok) throw new UpstreamUnavailableError(res.status);
      return res.json();
    }),
});

const cacheKey = (req: GetPlayerStatsRequest, measure: "Base" | "Advanced", season: string): string =>
  `lps:${season}:${measure}:${req.perMode}:${windowByKey(req.window).lastNGames}`;

async function fetchWithCache(
  req: GetPlayerStatsRequest,
  measure: "Base" | "Advanced",
  season: string,
): Promise<PlayerStatRow[]> {
  const key = cacheKey(req, measure, season);
  if (!req.forceFresh) {
    const hit = await cache.get<PlayerStatRow[]>(key);
    if (hit) return hit;
  }
  const rows = await throttle.run(() =>
    fetchLeagueDashPlayerStats({
      season,
      measureType: measure,
      perMode: req.perMode,
      lastNGames: windowByKey(req.window).lastNGames,
    }),
  );
  await cache.set(key, rows);
  return rows;
}

/** Season comes from leaguedashplayerstats. L5/L10 are each player's own games, never LastNGames. */
async function fetchWindow(window: WindowKey, perMode: PerModeKey, forceFresh?: boolean): Promise<OwnWindowsResult> {
  const lastN = windowByKey(window).lastNGames;
  if (lastN > 0) return ownWindows.getRows(currentSeason(), lastN, perMode, forceFresh);
  return { rows: await fetchSeasonRows(window, perMode, forceFresh), staleSince: null };
}

async function fetchSeasonRows(
  window: WindowKey,
  perMode: PerModeKey,
  forceFresh?: boolean,
): Promise<PlayerStatRow[]> {
  const season = currentSeason();
  const req: GetPlayerStatsRequest = {
    type: "getPlayerStats",
    yahooIds: [],
    window,
    perMode,
    forceFresh,
  };
  const [base, adv] = await Promise.all([
    fetchWithCache(req, "Base", season),
    fetchWithCache(req, "Advanced", season),
  ]);
  return Array.from(mergeBaseAndAdvanced(base, adv).values());
}

async function handleGetPlayerStats(req: GetPlayerStatsRequest): Promise<MsgResponse> {
  try {
    const season = currentSeason();
    const mapping = await loadMapping(season);
    const yahooToNba = new Map(mapping.map((m) => [m.yahooId, m.nbaId]));

    const { rows, staleSince } = await fetchWindow(req.window, req.perMode, req.forceFresh);
    const byNbaId = new Map(rows.map((r) => [r.nbaId, r]));

    const byYahooId: Record<YahooPlayerId, PlayerStatRow | null> = {};
    for (const yahooId of req.yahooIds) {
      const nbaId = yahooToNba.get(yahooId);
      byYahooId[yahooId] = nbaId ? byNbaId.get(nbaId) ?? null : null;
    }

    const response: GetPlayerStatsResponse = {
      type: "getPlayerStatsResponse",
      byYahooId,
      fetchedAt: Date.now(),
      staleSince,
      shading: buildShadingPayload(rows, byYahooId),
    };
    return response;
  } catch (e) {
    if (e instanceof RateLimitedError || e instanceof ThrottledError) {
      throttle.triggerCooldown();
      const r: ErrorResponse = { type: "error", code: "RATE_LIMITED", message: String(e) };
      return r;
    }
    if (e instanceof UpstreamUnavailableError) {
      return { type: "error", code: "UPSTREAM_UNAVAILABLE", message: String(e) };
    }
    log.error("handleGetPlayerStats", e);
    return { type: "error", code: "UNKNOWN", message: String(e) };
  }
}

async function handleBootstrapPlayers(
  req: BootstrapPlayersRequest,
): Promise<BootstrapPlayersResponse | ErrorResponse> {
  try {
    const { added, unmapped } = await bootstrapPlayers(req.season, req.players, req.forceFresh);
    return { type: "bootstrapPlayersResponse", added, unmapped };
  } catch (e) {
    if (e instanceof RateLimitedError || e instanceof ThrottledError) {
      throttle.triggerCooldown();
      return { type: "error", code: "RATE_LIMITED", message: String(e) };
    }
    if (e instanceof UpstreamUnavailableError) {
      return { type: "error", code: "UPSTREAM_UNAVAILABLE", message: String(e) };
    }
    log.error("handleBootstrapPlayers", e);
    return { type: "error", code: "UNKNOWN", message: String(e) };
  }
}

async function handleGetSettings(): Promise<GetSettingsResponse | ErrorResponse> {
  try {
    const settings = await loadSettings();
    return { type: "getSettingsResponse", settings };
  } catch (e) {
    log.error("handleGetSettings", e);
    return { type: "error", code: "UNKNOWN", message: String(e) };
  }
}

async function handleSaveSettings(
  req: SaveSettingsRequest,
): Promise<SaveSettingsResponse | ErrorResponse> {
  try {
    await saveSettings(req.patch ?? {});
    return { type: "saveSettingsResponse" };
  } catch (e) {
    log.error("handleSaveSettings", e);
    return { type: "error", code: "UNKNOWN", message: String(e) };
  }
}

async function handleGetSpiderData(
  req: GetSpiderDataRequest,
): Promise<GetSpiderDataResponse | ErrorResponse> {
  try {
    const season = currentSeason();
    const mapping = await loadMapping(season);
    const map = new Map(mapping.map((m) => [m.yahooId, m.nbaId]));
    let staleSince: number | null = null;
    return await buildSpiderData({
      yahooId: req.yahooId,
      perMode: req.perMode,
      mapping: map,
      fetchMergedForWindow: async (window, perMode) => {
        const r = await fetchWindow(window, perMode);
        if (r.staleSince !== null) staleSince = r.staleSince;
        return r.rows;
      },
      getLastPlayed: (nbaId) => ownWindows.getLastPlayed(season, nbaId),
      getStaleSince: () => staleSince,
    });
  } catch (e) {
    if (e instanceof RateLimitedError || e instanceof ThrottledError) {
      throttle.triggerCooldown();
      return { type: "error", code: "RATE_LIMITED", message: String(e) };
    }
    if (e instanceof UpstreamUnavailableError) {
      return { type: "error", code: "UPSTREAM_UNAVAILABLE", message: String(e) };
    }
    log.error("handleGetSpiderData", e);
    return { type: "error", code: "UNKNOWN", message: String(e) };
  }
}

async function handleGetMatchupInputs(
  req: GetMatchupInputsRequest,
): Promise<GetMatchupInputsResponse | ErrorResponse> {
  try {
    return await buildMatchupInputs(req, {
      loadMapping,
      bootstrap: (season, players) => bootstrapPlayers(season, players),
      getSchedule: (season) => schedule.getGames(season),
      getLastGames: (season, ids) => ownWindows.getLastGames(season, ids),
      getLastPlayed: (season, nbaId) => ownWindows.getLastPlayed(season, nbaId),
      now: Date.now,
    });
  } catch (e) {
    if (e instanceof RateLimitedError || e instanceof ThrottledError) {
      throttle.triggerCooldown();
      return { type: "error", code: "RATE_LIMITED", message: String(e) };
    }
    if (e instanceof UpstreamUnavailableError) {
      return { type: "error", code: "UPSTREAM_UNAVAILABLE", message: String(e) };
    }
    log.error("handleGetMatchupInputs", e);
    return { type: "error", code: "UNKNOWN", message: String(e) };
  }
}

// Eagerly open the cache so first request is fast.
void cache.open();

// Expose configs and the handler to the SW console for manual smoke-testing.
// chrome.runtime.sendMessage called from inside the SW does NOT loop back to
// its own onMessage listener — it dispatches to other contexts. So smoke tests
// from the SW devtools call `hoopradar.getPlayerStats(...)` directly instead.
(globalThis as unknown as Record<string, unknown>).hoopradar = {
  ADVANCED_COLUMNS,
  BASE_OVERRIDE_COLUMNS,
  cache,
  getPlayerStats: handleGetPlayerStats,
  bootstrapPlayers: handleBootstrapPlayers,
  getSpiderData: handleGetSpiderData,
  getMatchupInputs: handleGetMatchupInputs,
  saveMapping,
  loadMapping,
  schedule,
};

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (isGetPlayerStatsRequest(msg)) {
    void handleGetPlayerStats(msg).then(sendResponse);
    return true; // async response
  }
  if (isBootstrapPlayersRequest(msg)) {
    void handleBootstrapPlayers(msg).then(sendResponse);
    return true; // async response
  }
  if (isGetSettingsRequest(msg)) {
    void handleGetSettings().then(sendResponse);
    return true; // async response
  }
  if (isSaveSettingsRequest(msg)) {
    void handleSaveSettings(msg).then(sendResponse);
    return true; // async response
  }
  if (isGetSpiderDataRequest(msg)) {
    void handleGetSpiderData(msg).then(sendResponse);
    return true; // async response
  }
  if (isGetMatchupInputsRequest(msg)) {
    void handleGetMatchupInputs(msg).then(sendResponse);
    return true; // async response
  }
  sendResponse({ type: "error", code: "BAD_REQUEST", message: "unknown message" });
  return false;
});

log.info("service worker booted");
