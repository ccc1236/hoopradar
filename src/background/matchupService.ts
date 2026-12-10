import type { GetMatchupInputsRequest, GetMatchupInputsResponse, MatchupPlayerInputs } from "../shared/messages.js";
import type { LastPlayed } from "../shared/lastPlayed.js";
import type { ScheduledGame } from "../shared/matchup.js";
import { gameDatesLeft } from "../shared/matchupGames.js";
import type { YahooPlayer } from "./playerMapping.js";
import type { LastGamesResult } from "./ownWindowsStore.js";
import { log } from "../shared/logger.js";

export interface MatchupServiceDeps {
  loadMapping(season: string): Promise<{ yahooId: string; nbaId: number }[]>;
  /** Adds the given Yahoo players to the season mapping (the existing bootstrapPlayers flow). */
  bootstrap(season: string, players: YahooPlayer[]): Promise<unknown>;
  getSchedule(season: string): Promise<ScheduledGame[]>;
  getLastGames(season: string, nbaIds: number[]): Promise<LastGamesResult>;
  getLastPlayed(season: string, nbaId: number): Promise<LastPlayed | null>;
  now(): number;
}

/**
 * Per Yahoo player: his remaining game dates this matchup week, his last 10 games and whether
 * he has been missing for weeks. Opponent players the user never saw on the
 * Players page are matched to nba.com first.
 */
export async function buildMatchupInputs(req: GetMatchupInputsRequest, deps: MatchupServiceDeps): Promise<GetMatchupInputsResponse> {
  const toMap = (m: { yahooId: string; nbaId: number }[]): Map<string, number> => new Map(m.map((e) => [e.yahooId, e.nbaId]));
  let mapping = toMap(await deps.loadMapping(req.season));
  const missing = req.players.filter((p) => !mapping.has(p.yahooId));
  if (missing.length > 0) {
    try {
      await deps.bootstrap(req.season, missing);
      mapping = toMap(await deps.loadMapping(req.season));
    } catch (e) {
      // Those players come back as null and the panel notes them; the rest still forecast.
      log.warn("matchup bootstrap failed", e);
    }
  }

  const ids = req.players.map((p) => mapping.get(p.yahooId)).filter((id): id is number => id !== undefined);
  const [schedule, last] = await Promise.all([deps.getSchedule(req.season), deps.getLastGames(req.season, ids)]);
  const now = deps.now();
  const tricodes = new Set(schedule.flatMap((g) => [g.home, g.away]));

  const players: GetMatchupInputsResponse["players"] = {};
  for (const p of req.players) {
    const nbaId = mapping.get(p.yahooId);
    if (nbaId === undefined) {
      players[p.yahooId] = null;
      continue;
    }
    const mine = last.players[nbaId];
    // Yahoo updates a trade at once, before his first game for the new team, and uses NBA tricodes.
    // His newest game-log team is the fallback if Yahoo's abbreviation isn't one.
    const team = tricodes.has(p.team) ? p.team : (mine?.team ?? p.team);
    const lastPlayed = await deps.getLastPlayed(req.season, nbaId);
    const inputs: MatchupPlayerInputs = {
      dates: gameDatesLeft(schedule, team, req.start, req.end, now),
      games: mine?.games ?? [],
      lastPlayedOld: lastPlayed?.old ?? false,
    };
    players[p.yahooId] = inputs;
  }
  return { type: "getMatchupInputsResponse", players, staleSince: last.staleSince };
}
