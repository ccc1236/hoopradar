import { describe, expect, it } from "vitest";
import { renderSpiderChart } from "../../src/ui/spider-chart.js";
import type { SpiderData } from "../../src/shared/spider.js";
import { formatAxisValue } from "../../src/shared/spiderAxes.js";

const fullData: SpiderData = {
  name: "Test Player",
  team: "PHX",
  position: "SG",
  perMode: "PerGame",
  windows: {
    season: { values: { PTS: 20, REB: 5 }, percentiles: { PTS: 65, REB: 45 }, ranks: { PTS: 80, REB: 130 }, n: { PTS: 240, REB: 240 }, leagueAvg: { PTS: 14, REB: 5.1 } },
    L10:    { values: { PTS: 24, REB: 5.5 }, percentiles: { PTS: 78, REB: 55 }, ranks: { PTS: 52, REB: 108 }, n: { PTS: 238, REB: 238 }, leagueAvg: { PTS: 14, REB: 5.0 } },
    L5:     { values: { PTS: 28, REB: 6 }, percentiles: { PTS: 85, REB: 62 }, ranks: { PTS: 35, REB: 90 }, n: { PTS: 236, REB: 236 }, leagueAvg: { PTS: 13.9, REB: 5.0 } },
  },
};

describe("renderSpiderChart", () => {
  it("returns an SVG element", () => {
    const svg = renderSpiderChart(fullData);
    expect(svg.tagName.toLowerCase()).toBe("svg");
  });

  it("draws 4 gridline polygons, 9 spokes, and 3 data polygons", () => {
    const svg = renderSpiderChart(fullData);
    expect(svg.querySelectorAll("polygon[data-role='gridline']").length).toBe(4);
    expect(svg.querySelectorAll("line[data-role='spoke']").length).toBe(9);
    expect(svg.querySelectorAll("polygon[data-role='window']").length).toBe(3);
  });

  it("renders 9 axis labels with the configured key text", () => {
    const svg = renderSpiderChart(fullData);
    const keys = Array.from(svg.querySelectorAll<SVGTextElement>("text[data-role='axis-key']"));
    // The label is the first text node; a move arrow lives in a child tspan.
    expect(keys.map((k) => k.firstChild?.textContent)).toEqual([
      "3PTM", "PTS", "REB", "AST", "STL", "BLK", "TO↓", "TS%", "USG%",
    ]);
  });

  it("omits a window's polygon when that slice is null", () => {
    const data = { ...fullData, windows: { ...fullData.windows, L5: null } };
    const svg = renderSpiderChart(data);
    const polys = svg.querySelectorAll("polygon[data-role='window']");
    expect(polys.length).toBe(2);
    expect(svg.querySelector('polygon[data-window="L5"]')).toBeNull();
  });

  it("renders an empty grid (no polygons, no loading text) when data is null", () => {
    // The card's verdict banner carries the single "Loading..." line.
    const svg = renderSpiderChart(null);
    expect(svg.querySelectorAll("polygon[data-role='window']").length).toBe(0);
    expect(svg.querySelectorAll("polygon[data-role='gridline']").length).toBe(4);
    expect(svg.querySelector("text")).toBeNull();
  });

  it("renders 9 invisible axis hit-areas keyed by stat", () => {
    const svg = renderSpiderChart(fullData);
    const hits = Array.from(svg.querySelectorAll<SVGCircleElement>("circle[data-role='axis-hit']"));
    expect(hits.length).toBe(9);
    expect(hits.map((h) => h.getAttribute("data-axis-key"))).toEqual([
      "FG3M", "PTS", "REB", "AST", "STL", "BLK", "TOV", "TS_PCT", "USG_PCT",
    ]);
  });

  it("marks the active axis spoke and label when activeAxisKey is given", () => {
    const svg = renderSpiderChart(fullData, "PTS");
    const activeKeys = Array.from(svg.querySelectorAll("text[data-role='axis-key'][data-active='1']"));
    expect(activeKeys.length).toBe(1);
    expect(activeKeys[0]?.firstChild?.textContent).toBe("PTS");
    expect(svg.querySelectorAll("line[data-role='spoke'][data-active='1']").length).toBe(1);
  });

  it("does not highlight any spoke on the loading skeleton even if a key is passed", () => {
    const svg = renderSpiderChart(null, "PTS");
    expect(svg.querySelectorAll("[data-active='1']").length).toBe(0);
  });

  it("draws an up arrow when L5 beats Season by 8 or more percentile points", () => {
    // fullData: PTS season 65 -> L5 85 (+20), REB 45 -> 62 (+17)
    const svg = renderSpiderChart(fullData);
    const arrows = Array.from(svg.querySelectorAll("tspan[data-role='axis-arrow']"));
    expect(arrows.map((a) => a.getAttribute("data-dir"))).toEqual(["up", "up"]);
  });

  it("draws no arrow for a move under 8", () => {
    const d = structuredClone(fullData);
    d.windows.L5!.percentiles = { PTS: 72, REB: 52 };
    expect(renderSpiderChart(d).querySelector("tspan[data-role='axis-arrow']")).toBeNull();
  });

  it("dashes the Season polygon and dots the L5 points", () => {
    const svg = renderSpiderChart(fullData);
    expect(svg.querySelector('polygon[data-window="season"]')!.getAttribute("stroke-dasharray")).toBe("4 3");
    expect(svg.querySelector('polygon[data-window="L5"]')!.getAttribute("stroke")).toBe("#2f63a3");
    expect(svg.querySelectorAll("circle[data-role='l5-dot']").length).toBe(9);
  });

  it("shows the missing-value placeholder for a missing L10 window", () => {
    const d = { ...fullData, windows: { ...fullData.windows, L10: null } };
    const svg = renderSpiderChart(d);
    expect(svg.querySelector('polygon[data-window="L10"]')).toBeNull();
    const l10 = svg.querySelector("text[data-role='axis-value'][data-window='L10']");
    expect(l10!.textContent).toBe(formatAxisValue("PTS", null));
  });
});
