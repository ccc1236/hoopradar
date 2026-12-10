import type { ScheduledGame } from "./matchup.js";

/** Rows that never start: injured list, and "--" for a player no longer on the roster. Bench players can start. */
const NEVER_START = new Set(["IL", "IL+", "--"]);

/** A team's game dates (Eastern) inside the matchup week, inclusive, for games that haven't tipped off. */
export function gameDatesLeft(games: readonly ScheduledGame[], team: string, start: string, end: string, nowMs: number): string[] {
  const out: string[] = [];
  for (const g of games) {
    if ((g.home === team || g.away === team) && g.date >= start && g.date <= end && g.tipoffMs > nowMs) out.push(g.date);
  }
  return out.sort();
}

/**
 * Whether a rostered player can start in the forecast: active or bench (owner's
 * rule: some GMs bench players until the last minute), not IL or removed, not
 * Out, and not missing for weeks. The daily slot fill decides who actually plays.
 */
export function canStart(p: { slot: string; status: string | null }, lastPlayedOld: boolean): boolean {
  return !NEVER_START.has(p.slot) && p.status !== "O" && !lastPlayedOld;
}

/** Whether Yahoo's "Remaining" counts a player: everyone rostered except IL, removed and Out. */
export function yahooCounts(p: { slot: string; status: string | null }): boolean {
  return !NEVER_START.has(p.slot) && p.status !== "O";
}

/** A note when our games-left count disagrees with Yahoo's "Remaining", or null. */
export function checksumNote(teamName: string, ours: number, yahoo: number | null): string | null {
  if (yahoo === null || ours === yahoo) return null;
  return `${teamName} games left: ours ${ours}, Yahoo ${yahoo}`;
}
