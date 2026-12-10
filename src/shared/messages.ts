import type { PerModeKey, PlayerStatRow, SeasonString, WindowKey, YahooPlayerId } from "./types.js";
import type { YahooPlayer } from "../background/playerMapping.js";
import type { FilterSettings } from "./settings.js";
import type { GetSpiderDataRequest, GetSpiderDataResponse } from "./spider.js";
import type { ShadingPayload } from "./shading.js";
import type { GameLine } from "./matchup.js";

export const WINDOW_KEYS: readonly WindowKey[] = ["Season", "Last5", "Last10"];
export const PER_MODE_KEYS: readonly PerModeKey[] = ["PerGame", "Per36"];

export interface GetPlayerStatsRequest {
  type: "getPlayerStats";
  yahooIds: YahooPlayerId[];
  window: WindowKey;
  perMode: PerModeKey;
  /** if true, bypass cache and refetch */
  forceFresh?: boolean;
}

export interface GetPlayerStatsResponse {
  type: "getPlayerStatsResponse";
  byYahooId: Record<YahooPlayerId, PlayerStatRow | null>;
  fetchedAt: number;
  /** When the L5/L10 rows were downloaded, if a newer download failed. Null when current. */
  staleSince: number | null;
  /** League baseline and per-player sample info for the shaded advanced columns. */
  shading: ShadingPayload;
}

export interface ErrorResponse {
  type: "error";
  code: "RATE_LIMITED" | "UPSTREAM_UNAVAILABLE" | "BAD_REQUEST" | "UNKNOWN";
  message: string;
}

export type MessageRequest = GetPlayerStatsRequest;
export type MessageResponse = GetPlayerStatsResponse | ErrorResponse;

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

export function isGetPlayerStatsRequest(v: unknown): v is GetPlayerStatsRequest {
  if (!isObject(v)) return false;
  if (v.type !== "getPlayerStats") return false;
  if (!Array.isArray(v.yahooIds)) return false;
  if (!v.yahooIds.every((id) => typeof id === "string")) return false;
  if (typeof v.window !== "string" || !(WINDOW_KEYS as readonly string[]).includes(v.window)) return false;
  if (typeof v.perMode !== "string" || !(PER_MODE_KEYS as readonly string[]).includes(v.perMode)) return false;
  if (v.forceFresh !== undefined && typeof v.forceFresh !== "boolean") return false;
  return true;
}

export interface BootstrapPlayersRequest {
  type: "bootstrapPlayers";
  season: SeasonString;
  players: YahooPlayer[];
  /** if true, invalidate any cached NBA list before matching */
  forceFresh?: boolean;
}

export interface BootstrapPlayersResponse {
  type: "bootstrapPlayersResponse";
  added: number;
  unmapped: YahooPlayerId[];
}

export type AnyRequest = GetPlayerStatsRequest | BootstrapPlayersRequest | GetSpiderDataRequest;
export type AnyResponse = GetPlayerStatsResponse | BootstrapPlayersResponse | GetSpiderDataResponse | ErrorResponse;

export function isBootstrapPlayersRequest(v: unknown): v is BootstrapPlayersRequest {
  if (!isObject(v)) return false;
  if (v.type !== "bootstrapPlayers") return false;
  if (typeof v.season !== "string") return false;
  if (!Array.isArray(v.players)) return false;
  for (const p of v.players) {
    if (!isObject(p)) return false;
    if (typeof p.yahooId !== "string") return false;
    if (typeof p.name !== "string") return false;
    if (typeof p.team !== "string") return false;
  }
  if (v.forceFresh !== undefined && typeof v.forceFresh !== "boolean") return false;
  return true;
}

export type { GetSpiderDataRequest, GetSpiderDataResponse } from "./spider.js";

export function isGetSpiderDataRequest(v: unknown): v is GetSpiderDataRequest {
  if (!isObject(v)) return false;
  if (v.type !== "getSpiderData") return false;
  if (typeof v.yahooId !== "string") return false;
  if (typeof v.perMode !== "string" || !(PER_MODE_KEYS as readonly string[]).includes(v.perMode)) {
    return false;
  }
  return true;
}

/** The content script asks for each matchup player's forecast inputs. */
export interface GetMatchupInputsRequest {
  type: "getMatchupInputs";
  season: SeasonString;
  /** The matchup week, yyyy-mm-dd, inclusive. */
  start: string;
  end: string;
  players: YahooPlayer[];
}

export interface MatchupPlayerInputs {
  /** His NBA team's remaining game dates this matchup week (Eastern, yyyy-mm-dd). */
  dates: string[];
  /** His last 10 games (GAME_FIELDS order), newest first; empty when he has none. */
  games: GameLine[];
  lastPlayedOld: boolean;
}

export interface GetMatchupInputsResponse {
  type: "getMatchupInputsResponse";
  /** By Yahoo id; null for a player HoopRadar couldn't match to nba.com. */
  players: Record<YahooPlayerId, MatchupPlayerInputs | null>;
  staleSince: number | null;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isGetMatchupInputsRequest(v: unknown): v is GetMatchupInputsRequest {
  if (!isObject(v) || v.type !== "getMatchupInputs") return false;
  if (typeof v.season !== "string") return false;
  if (typeof v.start !== "string" || !ISO_DATE.test(v.start)) return false;
  if (typeof v.end !== "string" || !ISO_DATE.test(v.end)) return false;
  if (!Array.isArray(v.players)) return false;
  return v.players.every((p) => isObject(p) && typeof p.yahooId === "string" && typeof p.name === "string" && typeof p.team === "string");
}

// Settings-relay messages: content scripts in some Chrome MV3 builds do not
// see `chrome.storage` directly. The SW handles storage on their behalf.
export interface GetSettingsRequest {
  type: "getSettings";
}
export interface GetSettingsResponse {
  type: "getSettingsResponse";
  settings: FilterSettings;
}
export interface SaveSettingsRequest {
  type: "saveSettings";
  patch: Partial<FilterSettings>;
}
export interface SaveSettingsResponse {
  type: "saveSettingsResponse";
}

export function isGetSettingsRequest(v: unknown): v is GetSettingsRequest {
  return isObject(v) && v.type === "getSettings";
}

export function isSaveSettingsRequest(v: unknown): v is SaveSettingsRequest {
  if (!isObject(v)) return false;
  if (v.type !== "saveSettings") return false;
  if (v.patch === undefined) return true;
  return isObject(v.patch);
}
