import { describe, expect, it } from "vitest";
import { createMatchupPanel, type PanelView } from "../../src/ui/matchup-panel.js";
import type { SimResult } from "../../src/shared/matchupSim.js";

const cat = (label: string, win: number, supported = true) => ({ label, supported, win, tie: 0, loss: supported ? 1 - win : 0 });
const RESULT: SimResult = {
  categories: [cat("FG%", 0.54), cat("FTM", 0.8), cat("FT%", 0.2), cat("PTS", 0.96)],
  week: { win: 0.86, draw: 0.08, loss: 0.06 },
  mostLikely: { w: 7, l: 4, t: 0, share: 0.31 },
  topScores: [
    { w: 7, l: 4, t: 0, share: 0.31 },
    { w: 5, l: 6, t: 0, share: 0.2 },
    { w: 5, l: 5, t: 1, share: 0.1 },
  ],
};
const view = (over: Partial<Extract<PanelView, { result: SimResult }>> = {}): PanelView => ({
  week: 7, result: RESULT, gamesLeft: [20, 21], teamNotes: [null, null], notes: [], stale: null, ...over,
});
const mount = (v: PanelView) => {
  const host = createMatchupPanel(v);
  const root = host.shadowRoot!;
  return {
    host,
    text: (sel: string) => root.querySelector(sel)?.textContent?.trim() ?? null,
    attr: (sel: string, name: string) => root.querySelector(sel)?.getAttribute(name) ?? null,
    all: (sel: string) => Array.from(root.querySelectorAll<HTMLElement>(sel)),
  };
};

describe("createMatchupPanel", () => {
  it("headline, sub line, legend and most likely score", () => {
    const { text, attr } = mount(view());
    expect(text('[data-role="headline"]')).toBe("Win 86%");
    expect(text('[data-role="sub"]')).toBe("HoopRadar · Week 7 forecast · L10");
    expect(text('[data-role="legend-win"]')).toBe("Win 86%");
    expect(text('[data-role="legend-draw"]')).toBe("Draw 8%");
    expect(text('[data-role="legend-loss"]')).toBe("Lose 6%");
    expect(text('[data-role="most-likely"] .lab')).toBe("Most likely");
    expect(text('[data-role="most-likely"] .score')).toBe("7-4");
    expect(text('[data-role="most-likely"] .share')).toBe("31%");
    expect(attr('[data-role="headline"]', "title")).toBe("Each player's L10 games replayed 10,000 times · 20 vs 21 games left");
  });

  it("the most likely score sits in its own column beside the bar, not in the legend", () => {
    const { host } = mount(view());
    const ml = host.shadowRoot!.querySelector('[data-role="most-likely"]')!;
    expect(ml.closest(".legend")).toBeNull();
    expect(ml.parentElement!.classList.contains("wdl")).toBe(true);
  });

  it("hovering most likely opens a popover of the top scores, each marked win, loss or draw", () => {
    const { host, all, text } = mount(view());
    const ml = host.shadowRoot!.querySelector('[data-role="most-likely"]')!;
    expect(ml.getAttribute("tabindex")).toBe("0");
    expect(text('[data-role="top-scores"] .ph')).toBe("Most common final scores");
    const rows = all('[data-role="top-scores"] tr').map((r) => Array.from(r.querySelectorAll("td")).map((td) => td.textContent?.trim()));
    expect(rows).toEqual([
      ["7-4", "Win", "", "31%"],
      ["5-6", "Loss", "", "20%"],
      ["5-5-1", "Draw", "", "10%"],
    ]);
    expect(text('[data-role="top-scores"] .pf')).toBe("in 10,000 simulated weeks · top 3 cover 61%");
  });

  it("the bar's segments fill it exactly, even when the rounded labels add up to 99%", () => {
    const { all, text } = mount(view({ result: { ...RESULT, week: { win: 0.834, draw: 0.112, loss: 0.054 } } }));
    const widths = all('[data-role="bar"] i').map((i) => parseFloat(i.style.width));
    expect(widths.reduce((t, w) => t + w, 0)).toBeCloseTo(100, 6);
    expect(text('[data-role="legend-win"]')).toBe("Win 83%");
  });

  it("the bar's segments follow the shares", () => {
    const { all } = mount(view());
    expect(all('[data-role="bar"] i').map((i) => parseFloat(i.style.width))).toEqual([86, 8, 6]);
  });

  it("most likely with ties reads a-b-c", () => {
    const { text } = mount(view({ result: { ...RESULT, mostLikely: { w: 6, l: 4, t: 1, share: 0.12 } } }));
    expect(text('[data-role="most-likely"] .score')).toBe("6-4-1");
    expect(text('[data-role="most-likely"] .share')).toBe("12%");
  });

  it("chips in order, category over %, toned by threshold", () => {
    const { all } = mount(view());
    const chips = all('[data-role="chip"]');
    expect(chips.map((c) => c.querySelector(".c")!.textContent)).toEqual(["FG%", "FTM", "FT%", "PTS"]);
    expect(chips.map((c) => c.querySelector(".p")!.textContent)).toEqual(["54%", "80%", "20%", "96%"]);
    expect(chips.map((c) => c.dataset["tone"])).toEqual(["swing", "safe", "lost", "safe"]);
  });

  it("unsupported category: chip '-' and the week odds line instead of Win / Draw / Lose", () => {
    const result: SimResult = { categories: [cat("PTS", 0.9), cat("GS", 0, false)], week: null, mostLikely: null, topScores: [] };
    const { text, all } = mount(view({ result }));
    expect(all('[data-role="chip"]')[1]!.querySelector(".p")!.textContent).toBe("-");
    expect(all('[data-role="chip"]')[1]!.dataset["tone"]).toBe("none");
    expect(text('[data-role="week-unavailable"]')).toBe("Week odds unavailable: GS not supported");
    expect(text('[data-role="headline"]')).toBe("No week odds");
    expect(text('[data-role="legend-win"]')).toBeNull();
  });

  it("notes and the stale line render when present", () => {
    const { text, all } = mount(view({ notes: ["Team A games left: ours 19, Yahoo 20", "2 players without data not counted"], stale: "Couldn't update. Showing data from Dec 9" }));
    expect(all('[data-role="note"]').map((n) => n.textContent)).toEqual(["Team A games left: ours 19, Yahoo 20", "2 players without data not counted"]);
    expect(text('[data-role="stale"]')).toBe("Couldn't update. Showing data from Dec 9");
  });

  it("each team's games-left note sits on one line: yours at the left, theirs at the right edge", () => {
    const { text, host } = mount(view({ teamNotes: ["Team A: 1 more game if a benched player is started", "Team B: 2 more games if benched players are started"] }));
    expect(text('[data-role="team-note-left"]')).toBe("Team A: 1 more game if a benched player is started");
    expect(text('[data-role="team-note-right"]')).toBe("Team B: 2 more games if benched players are started");
    const row = host.shadowRoot!.querySelector('[data-role="team-note-left"]')!.parentElement!;
    expect(row).toBe(host.shadowRoot!.querySelector('[data-role="team-note-right"]')!.parentElement);
    // At the top inside the card, above the headline and bar.
    expect(row.parentElement!.classList.contains("slab")).toBe(true);
    expect(row.parentElement!.firstElementChild).toBe(row);
  });

  it("only the opponent's note still lands at the right edge", () => {
    const { text } = mount(view({ teamNotes: [null, "Team B games left: ours 9, Yahoo 21"] }));
    expect(text('[data-role="team-note-left"]')).toBe("");
    expect(text('[data-role="team-note-right"]')).toBe("Team B games left: ours 9, Yahoo 21");
  });

  it("no notes or stale line when there are none", () => {
    const { all, text } = mount(view());
    expect(all('[data-role="note"]')).toHaveLength(0);
    expect(text('[data-role="team-note-left"]')).toBeNull();
    expect(text('[data-role="stale"]')).toBeNull();
  });

  it("unavailable view shows one line", () => {
    const { text, all } = mount({ week: 7, unavailable: "game logs could not be loaded" });
    expect(text('[data-role="unavailable"]')).toBe("Forecast unavailable: game logs could not be loaded");
    expect(all('[data-role="chip"]')).toHaveLength(0);
  });
});
