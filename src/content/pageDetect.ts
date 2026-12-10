export type PageKind = "myTeam" | "players" | "matchup" | "unknown";

export interface PageInfo {
  kind: PageKind;
  leagueId?: string;
}

const HOST = "basketball.fantasysports.yahoo.com";
// My Team URLs use either the literal "team" or a numeric team ID
// (e.g. /nba/9144/1), and since the 2026-27 season also the numeric ID
// followed by "/team" (e.g. /nba/624/1/team). The Players page is literal
// "players", or "playersearch" after a name search (same table). The
// Matchups page is "matchup", with the week and teams in the query.
const ROUTE_RE = /^\/nba\/([^/]+)\/(team|players|playersearch|matchup|\d+(?:\/team)?)\/?$/;

export function detectPage(href: string): PageInfo {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return { kind: "unknown" };
  }
  if (url.host !== HOST) return { kind: "unknown" };
  const m = ROUTE_RE.exec(url.pathname);
  if (!m) return { kind: "unknown" };
  const leagueId = m[1]!;
  const route = m[2]!;
  if (route === "players" || route === "playersearch") return { kind: "players", leagueId };
  if (route === "matchup") return { kind: "matchup", leagueId };
  return { kind: "myTeam", leagueId };
}
