import { yahooPosition, yahooTeam } from "./yahoo.js";

export interface MatchupPlayer {
  yahooId: string;
  name: string;
  /** Yahoo's NBA team abbreviation, e.g. "DET". */
  yahooTeam: string;
  /** Positions Yahoo lists him at, e.g. ["PG", "SG"]. */
  positions: string[];
  /** Roster slot: "PG", "Util", "BN", "IL", "IL+", or "--" for a player no longer on the roster. */
  slot: string;
  /** Yahoo's injury badge ("O", "Q", "GTD", ...), or null. */
  status: string | null;
}

export interface MatchupTeam {
  name: string;
  /** Yahoo's "Remaining" games for the week, or null if the page doesn't show it. */
  remaining: number | null;
  /** Category label (without "*") to the totals row's text, e.g. "FGM/A" -> "273/534". */
  totals: Record<string, string>;
  players: MatchupPlayer[];
  /** The team's active (scoring) slots, filled or empty, e.g. ["PG", "SG", "G", ..., "Util"]. */
  slots: string[];
}

export interface MatchupPage {
  week: number;
  /** First and last day of the matchup week, yyyy-mm-dd. */
  start: string;
  end: string;
  /** Totals table columns in order; title is the header's full name; scoring is false where Yahoo marks the label with "*". */
  categories: { label: string; title: string; scoring: boolean }[];
  teams: [MatchupTeam, MatchupTeam];
  totalsTable: HTMLTableElement;
}

/** Slots that don't score: bench, injured list, and "--" for a player no longer on the roster. */
export const BENCH_SLOTS: ReadonlySet<string> = new Set(["BN", "IL", "IL+", "--"]);

const text = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const PLAYER_LINK = 'a[href*="/nba/players/"]';
const isPlayerLink = (a: Element): boolean => !/\/news\b/.test(a.getAttribute("href") ?? "");

function headerTexts(table: HTMLTableElement): string[] {
  return Array.from(table.querySelectorAll("thead th")).map((th) => text(th));
}

/** The team totals table: headed "Team", with no player links. Selected by structure, since Yahoo renames classes. */
export function findTotalsTable(doc: Document): HTMLTableElement | null {
  for (const t of Array.from(doc.querySelectorAll("table"))) {
    if (headerTexts(t)[0] === "Team" && !t.querySelector(PLAYER_LINK) && t.tBodies[0]?.rows.length === 2) return t;
  }
  return null;
}

/** The two roster tables, in page order: headed "Pos", holding player links. */
function findRosterTables(doc: Document): HTMLTableElement[] {
  return Array.from(doc.querySelectorAll("table")).filter((t) => headerTexts(t)[0] === "Pos" && t.querySelector(PLAYER_LINK));
}

function readWeek(doc: Document): { week: number; start: string; end: string } | null {
  let week: number | null = null;
  const dates: string[] = [];
  for (const a of Array.from(doc.querySelectorAll<HTMLAnchorElement>('a[href*="matchup?"][href*="date=20"]'))) {
    const href = a.getAttribute("href") ?? "";
    const d = /[?&]date=(\d{4}-\d{2}-\d{2})/.exec(href);
    const w = /[?&]week=(\d+)/.exec(href);
    if (!d || !w) continue;
    dates.push(d[1]!);
    week = Number(w[1]);
  }
  if (week === null || dates.length === 0) return null;
  dates.sort();
  return { week, start: dates[0]!, end: dates[dates.length - 1]! };
}

/** Yahoo shows "20 Remaining ... Remaining 21": the number sits before the left label and after the right one. */
function readRemaining(doc: Document): [number | null, number | null] {
  const labels = Array.from(doc.querySelectorAll("span")).filter((s) => text(s) === "Remaining");
  const num = (el: Element | null | undefined): number | null => (el && /^\d+$/.test(text(el)) ? Number(text(el)) : null);
  const left = labels[0];
  const right = labels[1];
  return [num(left?.previousElementSibling) ?? num(left?.nextElementSibling), num(right?.nextElementSibling) ?? num(right?.previousElementSibling)];
}

function readPlayer(row: HTMLTableRowElement): MatchupPlayer | null {
  const link = Array.from(row.querySelectorAll(PLAYER_LINK)).find(isPlayerLink);
  const yahooId = link?.getAttribute("data-ys-playerid") ?? "";
  if (!link || !/^\d+$/.test(yahooId)) return null;
  const slot = row.querySelector("[data-pos]")?.getAttribute("data-pos") ?? text(row.cells[0]);
  // The injury badge is the span right after the name link; the news icon span holds a link instead.
  const next = link.nextElementSibling;
  const badge = next && next.tagName === "SPAN" && !next.querySelector("a") ? text(next) : "";
  return {
    yahooId,
    name: (link.getAttribute("title") || text(link)).trim(),
    yahooTeam: yahooTeam(row) ?? "",
    positions: (yahooPosition(row) ?? "").split(",").filter((x) => x !== ""),
    slot,
    status: badge || null,
  };
}

/** Everything the forecast needs from Yahoo's Matchups page, or null if the page isn't one it can read. */
export function readMatchupPage(doc: Document): MatchupPage | null {
  const totalsTable = findTotalsTable(doc);
  const week = readWeek(doc);
  const rosters = findRosterTables(doc);
  if (!totalsTable || !week || rosters.length !== 2) return null;

  const ths = Array.from(totalsTable.querySelectorAll("thead th")).slice(1);
  const categories = ths
    .map((th) => ({ h: text(th), title: (th.getAttribute("title") ?? "").trim() }))
    .filter(({ h }) => h !== "")
    .map(({ h, title }) => ({ label: h.replace(/\*$/, ""), title, scoring: !h.endsWith("*") }));
  const remaining = readRemaining(doc);

  const teams = Array.from(totalsTable.tBodies[0]!.rows).map((row, i): MatchupTeam => {
    const totals: Record<string, string> = {};
    categories.forEach((c, j) => {
      totals[c.label] = text(row.cells[j + 1]);
    });
    const rows = Array.from(rosters[i]!.tBodies[0]?.rows ?? []);
    const players = rows.map(readPlayer).filter((p): p is MatchupPlayer => p !== null);
    const slots = rows
      .map((r) => r.querySelector("[data-pos]")?.getAttribute("data-pos") ?? "")
      .filter((s) => s !== "" && !BENCH_SLOTS.has(s));
    return { name: text(row.cells[0]), remaining: remaining[i] ?? null, totals, players, slots };
  });

  return { ...week, categories, teams: [teams[0]!, teams[1]!], totalsTable };
}
