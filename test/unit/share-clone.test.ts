import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSpiderTooltipController } from "../../src/ui/spider-tooltip.js";
import { prepareShareClone } from "../../src/ui/share-clone.js";
import { SHARE_FOOTNOTE } from "../../src/shared/shareText.js";
import { logoDataUrl } from "../../src/ui/share-logo.js";
import type { GetSpiderDataResponse, SpiderData } from "../../src/shared/spider.js";

const AXIS_KEYS = ["FG3M", "PTS", "REB", "AST", "STL", "BLK", "TOV", "TS_PCT", "USG_PCT"] as const;
function fullSlice(pcts: number[]): NonNullable<SpiderData["windows"]["season"]> {
  const s: NonNullable<SpiderData["windows"]["season"]> = { values: {}, percentiles: {}, ranks: {}, n: {}, leagueAvg: {} };
  AXIS_KEYS.forEach((k, i) => { s.percentiles[k] = pcts[i]!; s.values[k] = pcts[i]! / 10; s.ranks[k] = 101 - pcts[i]!; s.n[k] = 240; s.leagueAvg[k] = 5; });
  return s;
}
// Trending up; the biggest move is TO at +22.
const trendingUpData: SpiderData = {
  name: "Jalen Johnson", team: "ATL", position: "F", perMode: "PerGame",
  windows: {
    season: fullSlice([55, 80, 88, 78, 75, 60, 30, 62, 79]),
    L10:    fullSlice([62, 77, 91, 82, 70, 64, 36, 68, 76]),
    L5:     fullSlice([74, 72, 94, 88, 58, 68, 52, 76, 72]),
  },
};
const strip = { facts: "2026-27 · Per Game · As of Dec 8", legal: "Data: nba.com. Not affiliated with Yahoo or the NBA" };

describe("prepareShareClone", () => {
  let controller: ReturnType<typeof createSpiderTooltipController>;
  let slab: HTMLElement;

  beforeEach(async () => {
    vi.useFakeTimers();
    document.body.innerHTML = "";
    Object.defineProperty(window, "innerWidth", { value: 1400, configurable: true });
    const table = document.createElement("table");
    table.innerHTML = `<tbody><tr><td><a data-ys-playerid="5583" href="/nba/players/5583/">Jalen Johnson</a></td></tr></tbody>`;
    document.body.appendChild(table);
    const send = vi.fn().mockResolvedValue({ type: "getSpiderDataResponse", ok: true, data: trendingUpData } satisfies GetSpiderDataResponse);
    controller = createSpiderTooltipController({ table, send, getPerMode: () => "PerGame", getWindow: () => "Last5" });
    table.querySelector("a")!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    await vi.advanceTimersByTimeAsync(0);
    slab = document.querySelector(".hoopradar-spider-host")!.shadowRoot!.querySelector(".slab") as HTMLElement;
  });
  afterEach(() => {
    controller.teardown();
    vi.useRealTimers();
    Object.defineProperty(window, "innerWidth", { value: 1024, configurable: true });
    document.body.innerHTML = "";
  });

  it("removes the close button and the share controls", () => {
    const c = prepareShareClone(slab, trendingUpData, "wide", strip);
    for (const role of ["close", "share", "share-menu", "share-status"]) expect(c.querySelector(`[data-role="${role}"]`)).toBeNull();
  });

  it("sets the requested layout class", () => {
    const t = prepareShareClone(slab, trendingUpData, "tall", strip);
    expect(t.classList.contains("portrait")).toBe(true);
    expect(t.classList.contains("landscape")).toBe(false);
    const w = prepareShareClone(slab, trendingUpData, "wide", strip);
    expect(w.classList.contains("landscape")).toBe(true);
    expect(w.classList.contains("portrait")).toBe(false);
    expect(w.classList.contains("pinned")).toBe(true);
  });

  it("shows the image footnote, never the axis detail", () => {
    slab.querySelector('[data-role="foot"]')!.classList.add("axis");
    slab.querySelector('[data-role="strip"]')!.className = "strip";
    const c = prepareShareClone(slab, trendingUpData, "wide", strip);
    expect(c.querySelector(".footnote")!.textContent).toBe(SHARE_FOOTNOTE);
    expect(c.querySelector('[data-role="foot"]')!.classList.contains("axis")).toBe(false);
    expect(c.querySelector('[data-role="strip"]')).toBeNull();
  });

  it("drops an open axis highlight from the image", () => {
    const hit = slab.querySelector("circle[data-role='axis-hit']") as SVGElement;
    hit.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(slab.querySelector("[data-active]")).not.toBeNull(); // the live card shows it
    const c = prepareShareClone(slab, trendingUpData, "wide", strip);
    expect(c.querySelector("[data-active]")).toBeNull();
    expect(c.querySelectorAll("polygon[data-role='window']").length).toBe(3);
  });

  it("re-renders the moves table so counting animations cannot leak into the image", () => {
    slab.querySelector('[data-role="moves"] b')!.textContent = "+3"; // mid count-up
    const c = prepareShareClone(slab, trendingUpData, "wide", strip);
    expect(c.querySelector('[data-role="moves"] b')!.textContent).toBe("+22");
  });

  it("adds the brand strip", () => {
    const c = prepareShareClone(slab, trendingUpData, "tall", strip);
    const b = c.querySelector('[data-role="brand"]')!;
    expect(b.textContent).toContain("hoopradar.app");
    expect(b.textContent).toContain(strip.facts);
    expect(b.textContent).toContain(strip.legal);
    expect(b.querySelector("img")!.getAttribute("src")).toBe(logoDataUrl());
  });

  it("leaves the live card untouched", () => {
    prepareShareClone(slab, trendingUpData, "tall", strip);
    expect(slab.querySelector('[data-role="close"]')).not.toBeNull();
    expect(slab.querySelector('[data-role="brand"]')).toBeNull();
  });
});
