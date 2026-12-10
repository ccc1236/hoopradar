/** One NBA regular-season game from the season schedule. */
export interface ScheduledGame {
  gameId: string;
  /** The game's date in US Eastern time (the NBA's game date), yyyy-mm-dd. */
  date: string;
  tipoffMs: number;
  /** Team tricodes, e.g. "DET". */
  home: string;
  away: string;
}

/**
 * The per-game stats the forecast needs, in the order a GameLine stores them.
 * All but the last two are nba.com game-log columns; GP is 1 for every game and
 * FO (fouled out) is 1 when PF is 6 or more.
 */
export const GAME_FIELDS = [
  "FGM", "FGA", "FTM", "FTA", "FG3M", "FG3A", "PTS", "OREB", "DREB", "REB",
  "AST", "STL", "BLK", "TOV", "PF", "DD2", "TD3", "MIN", "GP", "FO",
] as const;

export type GameField = (typeof GAME_FIELDS)[number];

/** One player's stats in one game, values in GAME_FIELDS order (missing stats as 0). */
export type GameLine = number[];

/** A player's last games, newest first, and his NBA team (tricode) in the newest one. */
export interface LastGames {
  team: string;
  games: GameLine[];
}
