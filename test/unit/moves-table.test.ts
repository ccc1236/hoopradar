import { describe, expect, it } from "vitest";
import { renderMovesTable } from "../../src/ui/moves-table.js";
import { SPIDER_AXES } from "../../src/shared/spiderAxes.js";
import type { SpiderData, WindowSlice } from "../../src/shared/spider.js";

function slice(pcts: number[], vals: number[]): WindowSlice {
  const percentiles: WindowSlice["percentiles"] = {};
  const values: WindowSlice["values"] = {};
  SPIDER_AXES.forEach((a, i) => { percentiles[a.key] = pcts[i]!; values[a.key] = vals[i]!; });
  return { values, percentiles, ranks: {}, n: {}, leagueAvg: {} };
}

// Axis order: FG3M, PTS, REB, AST, STL, BLK, TOV, TS_PCT, USG_PCT
const sample: SpiderData = {
  name: "Jalen Johnson", team: "ATL", position: "F", perMode: "PerGame",
  windows: {
    season: slice([55, 80, 88, 78, 75, 60, 30, 62, 79], [1.4, 19.6, 9.8, 5.1, 1.3, 0.7, 3.0, 0.578, 0.251]),
    L10:    slice([62, 77, 91, 82, 70, 64, 36, 68, 76], [1.6, 18.9, 10.4, 5.6, 1.2, 0.8, 2.8, 0.590, 0.246]),
    L5:     slice([74, 72, 94, 88, 58, 68, 52, 76, 72], [2.0, 17.8, 11.2, 6.4, 1.0, 0.9, 2.4, 0.612, 0.238]),
  },
};
const bigMove: SpiderData = {
  ...sample,
  windows: { ...sample.windows, L5: slice([95, 80, 88, 78, 75, 60, 30, 62, 79], [3.0, 19.6, 9.8, 5.1, 1.3, 0.7, 3.0, 0.578, 0.251]) },
};

describe("renderMovesTable", () => {
  it("lists six moves with Season, L10 and L5 values and a signed bar", () => {
    const t = renderMovesTable(sample)!;
    const rows = t.querySelectorAll("tr[data-role='move']");
    expect(rows.length).toBe(6);
    const first = rows[0]!;
    expect(first.getAttribute("data-key")).toBe("TOV");
    expect(first.querySelector(".l5")!.textContent).toBe("2.4");
    expect(first.querySelector(".bar b")!.textContent).toBe("+22");
    expect((first.querySelector(".bar i") as HTMLElement).style.width).toBe("24.2px");
    const stl = t.querySelector("tr[data-key='STL']")!;
    expect(stl.querySelector(".bar i")!.className).toBe("m");
    expect(stl.querySelector(".bar b")!.textContent).toBe("-17");
  });
  it("caps the bar at 26px", () => {
    expect((renderMovesTable(bigMove)!.querySelector(".bar i") as HTMLElement).style.width).toBe("26px");
  });
  it("shows '-' for a missing L10 window", () => {
    const t = renderMovesTable({ ...sample, windows: { ...sample.windows, L10: null } })!;
    expect(t.querySelector("tr[data-role='move'] .l10")!.textContent).toBe("-");
  });
  it("compares L10 with Season when L5 is missing", () => {
    const t = renderMovesTable({ ...sample, windows: { ...sample.windows, L5: null } })!;
    expect(t.querySelector("thead")!.textContent).toContain("L10 vs Szn");
    expect(t.querySelector("tr[data-role='move'] .l5")).toBeNull();
  });
  it("is null without Season data", () => {
    expect(renderMovesTable({ ...sample, windows: { ...sample.windows, season: null } })).toBeNull();
  });
  it("shows whole-number changes", () => {
    const d: SpiderData = { ...sample, windows: { ...sample.windows,
      season: slice([33.1, 80, 88, 78, 75, 60, 30, 62, 79], [1.4, 19.6, 9.8, 5.1, 1.3, 0.7, 3.0, 0.578, 0.251]),
      L5: slice([45.3, 80, 88, 78, 75, 60, 30, 62, 79], [2.0, 19.6, 9.8, 5.1, 1.3, 0.7, 3.0, 0.578, 0.251]) } };
    const b = renderMovesTable(d)!.querySelector("tr[data-key='FG3M'] .bar b") as HTMLElement;
    expect(b.textContent).toBe("+12");
    expect(b.dataset["v"]).toBe("12");
  });
});
