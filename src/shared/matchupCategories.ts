import { GAME_FIELDS, type GameField } from "./matchup.js";

/** A team's summed stats for the week, one number per GAME_FIELDS entry. */
export type Totals = Record<GameField, number>;

/**
 * How one Yahoo category is computed from Totals. A "ratio" is num / den from
 * summed totals, never an average of percentages. "pair" is Yahoo's combined
 * makes/attempts column (e.g. FGM/A "273/534"), which the forecast only reads.
 */
export type CategoryRule =
  | { kind: "sum"; field: GameField; lowerWins: boolean; decimals: number }
  | { kind: "ratio"; num: GameField; den: GameField; lowerWins: boolean; decimals: number }
  | { kind: "pair"; num: GameField; den: GameField; lowerWins: boolean; decimals: number };

const sum = (field: GameField, lowerWins = false, decimals = 0): CategoryRule => ({ kind: "sum", field, lowerWins, decimals });
const pct = (num: GameField, den: GameField): CategoryRule => ({ kind: "ratio", num, den, lowerWins: false, decimals: 3 });
const pair = (num: GameField, den: GameField): CategoryRule => ({ kind: "pair", num, den, lowerWins: false, decimals: 0 });

/** Yahoo's full category names (the header `title`), as on the league settings screen. */
const BY_TITLE: Record<string, CategoryRule> = {
  "Games Played": sum("GP"),
  "Minutes Played": sum("MIN"),
  "Field Goals Attempted": sum("FGA"),
  "Field Goals Made": sum("FGM"),
  "Field Goal Percentage": pct("FGM", "FGA"),
  "Free Throws Attempted": sum("FTA"),
  "Free Throws Made": sum("FTM"),
  "Free Throw Percentage": pct("FTM", "FTA"),
  "3-point Shots Attempted": sum("FG3A"),
  "3-point Shots Made": sum("FG3M"),
  "3-point Percentage": pct("FG3M", "FG3A"),
  "Points Scored": sum("PTS"),
  "Offensive Rebounds": sum("OREB"),
  "Defensive Rebounds": sum("DREB"),
  "Total Rebounds": sum("REB"),
  Assists: sum("AST"),
  Steals: sum("STL"),
  "Blocked Shots": sum("BLK"),
  Turnovers: sum("TOV", true),
  "Assist/Turnover Ratio": { kind: "ratio", num: "AST", den: "TOV", lowerWins: false, decimals: 2 },
  "Personal Fouls": sum("PF", true),
  "Times Fouled Out": sum("FO", true),
  "Double-Doubles": sum("DD2"),
  "Triple-Doubles": sum("TD3"),
  "Field Goals Made/Field Goals Attempted": pair("FGM", "FGA"),
  "Free Throws Made/Free Throws Attempted": pair("FTM", "FTA"),
  "3-point Shots Made/3-point Shots Attempted": pair("FG3M", "FG3A"),
};

/** Fallback by short label, for a header without a title. */
const BY_LABEL: Record<string, string> = {
  GP: "Games Played", MIN: "Minutes Played", FGA: "Field Goals Attempted", FGM: "Field Goals Made",
  "FG%": "Field Goal Percentage", FTA: "Free Throws Attempted", FTM: "Free Throws Made", "FT%": "Free Throw Percentage",
  "3PTA": "3-point Shots Attempted", "3PTM": "3-point Shots Made", "3PT%": "3-point Percentage", PTS: "Points Scored",
  OREB: "Offensive Rebounds", DREB: "Defensive Rebounds", REB: "Total Rebounds", AST: "Assists", ST: "Steals",
  BLK: "Blocked Shots", TO: "Turnovers", "A/T": "Assist/Turnover Ratio", PF: "Personal Fouls", DD: "Double-Doubles",
  TD: "Triple-Doubles", "FGM/A": "Field Goals Made/Field Goals Attempted", "FTM/A": "Free Throws Made/Free Throws Attempted",
  "3PTM/A": "3-point Shots Made/3-point Shots Attempted",
};

/** The rule for a Yahoo category, or null when the game logs cannot compute it. */
export function ruleFor(cat: { label: string; title: string }): CategoryRule | null {
  return BY_TITLE[cat.title] ?? BY_TITLE[BY_LABEL[cat.label] ?? ""] ?? null;
}

export function emptyTotals(): Totals {
  return Object.fromEntries(GAME_FIELDS.map((f) => [f, 0])) as Totals;
}

/** The category's value for a team, or null for a ratio with nothing to divide by. */
export function categoryValue(rule: CategoryRule, t: Totals): number | null {
  if (rule.kind === "sum") return t[rule.field];
  return t[rule.den] > 0 ? t[rule.num] / t[rule.den] : null;
}

const shown = (v: number, decimals: number): number => Math.round(v * 10 ** decimals);

/** Win, loss or tie for the left team, compared at the precision Yahoo displays. */
export function decide(rule: CategoryRule, mine: Totals, theirs: Totals): "W" | "L" | "T" {
  const a = categoryValue(rule, mine);
  const b = categoryValue(rule, theirs);
  if (a === null && b === null) return "T";
  if (a === null) return "L";
  if (b === null) return "W";
  const x = shown(a, rule.decimals);
  const y = shown(b, rule.decimals);
  if (x === y) return "T";
  return (x > y) !== rule.lowerWins ? "W" : "L";
}

/** A totals cell as a number. Yahoo shows "-" (or nothing) before a team's first game, which means 0. */
const num = (s: string | undefined): number | null => {
  const t = (s ?? "").replace(/,/g, "").trim();
  if (t === "" || t === "-") return 0;
  const v = Number(t);
  return Number.isFinite(v) ? v : null;
};

/**
 * A league can score A/T without an AST or TO column. The shown ratio (2 decimals)
 * then gives the missing count: TO = AST / ratio, AST = TO x ratio, rounded to a
 * whole number. Yahoo shows "-" for A/T while a team has no turnovers.
 */
function deriveFromRatio(
  categories: { label: string; title: string }[],
  row: Record<string, string>,
  totals: Totals,
  have: Set<GameField>,
): void {
  const at = categories.find((c) => {
    const r = ruleFor(c);
    return r?.kind === "ratio" && r.num === "AST" && r.den === "TOV";
  });
  if (!at) return;
  const text = (row[at.label] ?? "").trim();
  const ratio = text === "" || text === "-" ? null : Number(text);
  if (have.has("AST") && !have.has("TOV")) {
    if (ratio === null) totals.TOV = 0;
    else if (Number.isFinite(ratio) && ratio > 0) totals.TOV = Math.round(totals.AST / ratio);
    else return;
    have.add("TOV");
  } else if (have.has("TOV") && !have.has("AST") && ratio !== null && Number.isFinite(ratio)) {
    totals.AST = Math.round(totals.TOV * ratio);
    have.add("AST");
  }
}

/**
 * A team's totals from Yahoo's totals row. `missing` lists the scoring categories
 * whose inputs no column provided (e.g. a percentage without makes and attempts).
 */
export function totalsFromPage(
  categories: { label: string; title: string; scoring?: boolean }[],
  row: Record<string, string>,
): { totals: Totals; missing: string[] } {
  const totals = emptyTotals();
  const have = new Set<GameField>();
  for (const c of categories) {
    const rule = ruleFor(c);
    const cell = row[c.label];
    if (!rule || cell === undefined) continue;
    if (rule.kind === "sum") {
      const v = num(cell);
      if (v !== null) {
        totals[rule.field] = v;
        have.add(rule.field);
      }
    } else if (rule.kind === "pair") {
      const [m, a] = cell.split("/").map((x) => num(x));
      if (m != null && a != null) {
        totals[rule.num] = m;
        totals[rule.den] = a;
        have.add(rule.num).add(rule.den);
      }
    }
  }
  deriveFromRatio(categories, row, totals, have);
  const missing: string[] = [];
  for (const c of categories) {
    const rule = ruleFor(c);
    if (!rule || c.scoring === false) continue;
    const needs = rule.kind === "sum" ? [rule.field] : [rule.num, rule.den];
    if (needs.some((f) => !have.has(f))) missing.push(c.label);
  }
  return { totals, missing };
}
