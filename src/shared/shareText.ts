import type { PerModeKey } from "./types.js";
import type { SpiderData } from "./spider.js";
import { currentSeason } from "../background/season.js";

/** The two share image layouts: the pinned card's landscape and portrait shapes. */
export type ShareLayout = "wide" | "tall";

/** The pinned card's footnote without "Click an axis", since an image cannot be clicked. */
export const SHARE_FOOTNOTE = "Bar and number: change in league percentile. TO counts as better when lower.";

const LEGAL = "Data: nba.com. Not affiliated with Yahoo or the NBA";

/** The data's date: when saved data is shown, the day it was saved; otherwise when the card rendered it. */
export function shareAsOf(data: SpiderData, renderedAt: number): number {
  return data.staleSince ?? renderedAt;
}

/** Text for the brand strip under the shared card. */
export function shareStripText(perMode: PerModeKey, asOf: number, now: Date = new Date()): { facts: string; legal: string } {
  const per = perMode === "PerGame" ? "Per Game" : "Per 36";
  const day = new Date(asOf).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return { facts: `${currentSeason(now)} · ${per} · As of ${day}`, legal: LEGAL };
}

function slug(name: string): string {
  return name
    .replace(/['’]/g, "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** `hoopradar-<player-slug>-<yyyy-mm-dd>-<wide|tall>.png`, dated by the data's as-of day. */
export function shareFilename(name: string, asOf: number, layout: ShareLayout): string {
  const d = new Date(asOf);
  const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return `hoopradar-${slug(name)}-${ymd}-${layout}.png`;
}
