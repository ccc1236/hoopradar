import type { SimResult } from "../shared/matchupSim.js";
import { FONT_BODY, FONT_DISPLAY } from "./radar-fonts.js";

/** What the panel shows: a forecast, or one line saying why there is none. */
export type PanelView =
  | {
      week: number;
      result: SimResult;
      /** Games left for [left team, right team], as counted for the forecast. */
      gamesLeft: [number, number];
      /** Each team's games-left note (or null), shown on one line under that team's side, like Yahoo's Remaining bar. */
      teamNotes: [string | null, string | null];
      notes: string[];
      /** "Couldn't update. Showing data from <date>", or null when current. */
      stale: string | null;
    }
  | { week: number; unavailable: string };

const SAFE = 0.8;
const LOST = 0.2;

// The radar card's look (Sage slab, dark plate, blue frame), in the compact layout approved on 2026-12-10.
const STYLES = `
  :host { display: block; position: relative; z-index: 3; margin: 0 0 10px; text-align: left; letter-spacing: normal; }
  .slab { padding: 7px; border-radius: 12px; background: linear-gradient(160deg, #eef1eb, #c9d0c6 55%, #e3e7e0);
    box-shadow: inset 0 0 0 1px rgba(0,0,0,.14); color: #2c3631; font: 13px/1.4 ${FONT_BODY}; }
  .row { display: flex; gap: 8px; align-items: stretch; }
  .plate { flex: none; background: #2c3631; color: #edf0ea; border-radius: 7px; padding: 6px 12px 7px; }
  .sub { font-size: 8.5px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: #a9b4ad; }
  .headline { font: 800 21px/1 ${FONT_DISPLAY}; margin-top: 2px; color: #8fd19e; cursor: help; }
  .stale { font-size: 10px; color: #e6c46a; margin-top: 3px; }
  .wdl { flex: 1; background: #f6f8f3; border: 3px solid #3b6ea8; border-radius: 8px; padding: 7px 10px 5px;
    display: flex; flex-direction: column; justify-content: center; }
  .bar { display: flex; height: 9px; border-radius: 5px; overflow: hidden; background: #d2d9ce; }
  .bar i { display: block; }
  .w { background: #4f9a63; } .d { background: #b8c2b3; } .l { background: #c45a4f; }
  .legend { display: flex; gap: 16px; margin-top: 4px; font-size: 11px; color: #4c5752; align-items: center; }
  .legend span { display: flex; gap: 5px; align-items: center; }
  .legend .key { width: 10px; height: 10px; border-radius: 2px; display: inline-block; }
  .wdl.split { flex-direction: row; align-items: center; gap: 16px; padding: 6px 12px; }
  .bars { flex: 1; display: flex; flex-direction: column; justify-content: center; }
  .ml { flex: none; display: flex; align-items: baseline; gap: 8px; padding-left: 14px; border-left: 1px solid #d2d9ce; }
  .ml .lab { font-size: 11px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: #66716b; }
  .ml .score { font: 800 26px/1 ${FONT_DISPLAY}; color: #2c3631; }
  .ml .share { font-size: 15px; font-weight: 700; color: #4c5752; }
  .ml { position: relative; cursor: help; outline: none; }
  .ml .lab { border-bottom: 1px dotted #8a948e; }
  .pop { display: none; position: absolute; top: calc(100% + 10px); right: -6px; z-index: 5; width: 250px; background: #2c3631; color: #edf0ea;
    border-radius: 8px; padding: 10px 12px; box-shadow: 0 6px 18px rgba(0,0,0,.3); font-size: 12px; text-transform: none; letter-spacing: normal; }
  .ml:hover .pop, .ml:focus .pop { display: block; }
  .pop .ph { font-size: 9px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: #a9b4ad; margin-bottom: 6px; }
  .pop table { border-collapse: collapse; width: 100%; }
  .pop td { padding: 2px 0; }
  .pop .s { font: 800 18px/1 ${FONT_DISPLAY}; width: 52px; }
  .pop .r { font-size: 11px; font-weight: 700; width: 40px; }
  .pop .r.win { color: #8fd19e; } .pop .r.loss { color: #e89a90; } .pop .r.draw { color: #c9d0c6; }
  .pop .b i { display: block; height: 8px; border-radius: 4px; }
  .pop .b i.win { background: #4f9a63; } .pop .b i.loss { background: #c45a4f; } .pop .b i.draw { background: #b8c2b3; }
  .pop .p { text-align: right; font-weight: 700; width: 36px; }
  .pop .pf { margin-top: 6px; font-size: 10.5px; color: #a9b4ad; }
  .week-na { font-size: 12px; font-weight: 600; color: #4c5752; }
  .chips { display: grid; gap: 4px; margin-top: 6px; }
  .chip { border-radius: 6px; display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 6px 2px 5px; }
  .chip .c { font-size: 10.5px; font-weight: 700; color: #4c5752; }
  .chip .p { font: 800 19px/1 ${FONT_DISPLAY}; }
  .chip[data-tone="safe"] { background: #dcefe0; } .chip[data-tone="safe"] .p { color: #2f7d46; }
  .chip[data-tone="lost"] { background: #f6dedb; } .chip[data-tone="lost"] .p { color: #b8473d; }
  .chip[data-tone="swing"] { background: #f7ecc9; } .chip[data-tone="swing"] .p { color: #8a6a12; }
  .chip[data-tone="none"] { background: #e3e7e0; } .chip[data-tone="none"] .p { color: #8a948e; }
  .team-notes { margin: 0 4px 6px; font-size: 12px; font-weight: 600; color: #1f2622; display: flex; justify-content: space-between; gap: 16px; }
  .team-notes .right { text-align: right; }
  .notes { margin-top: 5px; font-size: 12px; font-weight: 600; color: #1f2622; display: flex; flex-direction: column; gap: 2px; }
  .unavailable { padding: 4px 6px; font-size: 12.5px; font-weight: 600; color: #4c5752; }
`;

const pct = (share: number): string => `${Math.round(share * 100)}%`;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string, role?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  if (role) e.dataset["role"] = role;
  return e;
}

function tone(share: number): "safe" | "lost" | "swing" {
  const shown = Math.round(share * 100) / 100;
  if (shown >= SAFE) return "safe";
  if (shown <= LOST) return "lost";
  return "swing";
}

function weekBox(result: SimResult): HTMLElement {
  const box = el("div", "wdl");
  if (!result.week) {
    const missing = result.categories.find((c) => !c.supported)?.label ?? "a category";
    box.append(el("div", "week-na", `Week odds unavailable: ${missing} not supported`, "week-unavailable"));
    return box;
  }
  const bar = el("div", "bar", undefined, "bar");
  for (const [cls, share] of [["w", result.week.win], ["d", result.week.draw], ["l", result.week.loss]] as const) {
    const seg = el("i", cls);
    seg.style.width = `${share * 100}%`; // unrounded, so the segments always fill the bar
    bar.append(seg);
  }
  const legend = el("div", "legend");
  for (const [cls, word, share, role] of [
    ["w", "Win", result.week.win, "legend-win"],
    ["d", "Draw", result.week.draw, "legend-draw"],
    ["l", "Lose", result.week.loss, "legend-loss"],
  ] as const) {
    const item = el("span", undefined, undefined, role);
    item.append(el("i", `key ${cls}`), document.createTextNode(`${word} ${pct(share)}`));
    legend.append(item);
  }
  const bars = el("div", "bars");
  bars.append(bar, legend);
  box.append(bars);
  const ml = result.mostLikely;
  if (ml) {
    // Its own column beside the bar (owner's pick, 2026-12-10), so the score can be large.
    box.classList.add("split");
    const col = el("div", "ml", undefined, "most-likely");
    col.tabIndex = 0;
    col.append(el("span", "lab", "Most likely"), el("span", "score", scoreText(ml)), el("span", "share", pct(ml.share)));
    if (result.topScores.length > 0) col.append(topScoresPopover(result.topScores));
    box.append(col);
  }
  return box;
}

const scoreText = (s: { w: number; l: number; t: number }): string => (s.t > 0 ? `${s.w}-${s.l}-${s.t}` : `${s.w}-${s.l}`);

/** The top scores, shown on hover or focus of the most likely column (owner's pick B, 2026-12-11). */
function topScoresPopover(scores: SimResult["topScores"]): HTMLDivElement {
  const pop = el("div", "pop", undefined, "top-scores");
  const table = el("table");
  const top = scores[0]!.share;
  for (const s of scores) {
    const outcome = s.w > s.l ? "win" : s.w < s.l ? "loss" : "draw";
    const row = el("tr");
    const bar = el("i", outcome);
    bar.style.width = `${Math.round((s.share / top) * 100)}%`;
    const barCell = el("td", "b");
    barCell.append(bar);
    row.append(el("td", "s", scoreText(s)), el("td", `r ${outcome}`, outcome[0]!.toUpperCase() + outcome.slice(1)), barCell, el("td", "p", pct(s.share)));
    table.append(row);
  }
  const covered = scores.reduce((t, s) => t + s.share, 0);
  pop.append(
    el("div", "ph", "Most common final scores"),
    table,
    el("div", "pf", `in 10,000 simulated weeks · top ${scores.length} cover ${pct(covered)}`),
  );
  return pop;
}

/** The forecast panel, in its own shadow root so Yahoo's styles can't reach it. */
export function createMatchupPanel(view: PanelView): HTMLDivElement {
  const host = document.createElement("div");
  host.className = "hoopradar-matchup-host";
  const root = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = STYLES;
  const slab = el("div", "slab");
  root.append(style, slab);

  if ("unavailable" in view) {
    slab.append(el("div", "unavailable", `Forecast unavailable: ${view.unavailable}`, "unavailable"));
    return host;
  }

  const { result } = view;
  const plate = el("div", "plate");
  plate.append(el("div", "sub", `HoopRadar · Week ${view.week} forecast · L10`, "sub"));
  const headline = el("div", "headline", result.week ? `Win ${pct(result.week.win)}` : "No week odds", "headline");
  headline.title = `Each player's L10 games replayed 10,000 times · ${view.gamesLeft[0]} vs ${view.gamesLeft[1]} games left`;
  plate.append(headline);
  if (view.stale) plate.append(el("div", "stale", view.stale, "stale"));

  const row = el("div", "row");
  row.append(plate, weekBox(result));

  const chips = el("div", "chips");
  chips.style.gridTemplateColumns = `repeat(${result.categories.length}, 1fr)`;
  for (const c of result.categories) {
    const chip = el("div", "chip", undefined, "chip");
    chip.dataset["tone"] = c.supported ? tone(c.win) : "none";
    chip.append(el("span", "c", c.label), el("span", "p", c.supported ? pct(c.win) : "-"));
    chips.append(chip);
  }
  slab.append(row, chips);

  if (view.teamNotes.some((n) => n !== null)) {
    const row = el("div", "team-notes");
    row.append(el("span", "left", view.teamNotes[0] ?? "", "team-note-left"), el("span", "right", view.teamNotes[1] ?? "", "team-note-right"));
    // At the top inside the card, under Yahoo's Remaining bar (owner's pick, 2026-12-10).
    slab.insertBefore(row, slab.firstChild);
  }
  if (view.notes.length > 0) {
    const notes = el("div", "notes");
    for (const n of view.notes) notes.append(el("div", undefined, n, "note"));
    slab.append(notes);
  }
  return host;
}
