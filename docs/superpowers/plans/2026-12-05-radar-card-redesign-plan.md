# Radar card redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle the radar card as a Sage slab with a verdict banner, a portrait hover preview that glides into a landscape pinned card with a "Biggest moves" table, new window colours and bundled Barlow fonts.

**Architecture:** Two new pure modules hold the logic (`src/shared/verdict.ts` for the verdict and the moves list, `src/ui/radarPlacement.ts` for where the pinned card goes) and are unit tested. The DOM pieces stay as small factories: the restyled `spider-chart.ts`, a new `moves-table.ts`, a font loader `radar-fonts.ts` and an animation module `radar-glide.ts`. `spider-tooltip.ts` keeps its controller role and wires them together. No new messages and no service worker changes.

**Tech Stack:** TypeScript strict with `noUncheckedIndexedAccess`, plain DOM + SVG in a shadow root, Web Animations API, Vitest (jsdom for DOM tests), Vite + `@crxjs/vite-plugin`.

**Spec:** `docs/superpowers/specs/2026-12-05-radar-card-redesign-design.md` (mockup: `.superpowers/brainstorm/radar-card-redesign-v9-verdicts.html`, local only).

## Global Constraints

- No new nba.com requests, no new message types, no changes under `src/background/`.
- Plain DOM and SVG only: no custom elements, no chart or animation libraries.
- Local imports end in `.js`; type imports use `import type`.
- No em or en dashes in user-facing strings, docs or commit messages.
- Commit as `ccc1236 <145925203+ccc1236@users.noreply.github.com>` (the repo default). End commit messages with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Before every commit: `npm run typecheck`, `npm test`, `npm run build` all pass.
- Any new test file that needs the DOM must be added to `environmentMatchGlobs` in `vite.config.ts` as `"jsdom"`.
- Colours, thresholds and copy are fixed by the spec; the values in this plan are copied from it.

## Review Focus

1. **A player with only 5 to 9 games (L10 slice is `null`)**: the L10 column shows `-`, its legend entry is dimmed, its polygon is gone, and the verdict still works from Season and L5. Test in Task 4.
2. **A stat missing from one window** (percentile `undefined`): left out of every count, so the grade reads `▲ 5/8`, and it never appears in the moves table. Test in Task 1.
3. **A narrow browser window** (under about 700px): pinning keeps the card portrait with the table under the radar, never off screen. Tests in Task 2 and Task 5.
4. **Pinning a second player, or closing, while the glide is still running**: exactly one card in the DOM afterwards, no leftover host. Test in Task 6.
5. **Per Mode change while pinned**: the card stays pinned and landscape, the table re-renders with the new numbers, and an open axis strip stays open. Test in Task 6.

---

### Task 1: Verdict and moves logic

**Files:**
- Create: `src/shared/verdict.ts`
- Modify: `src/shared/lastPlayed.ts` (add `lastPlayedDate`, use it inside `lastPlayedText`)
- Test: `test/unit/verdict.test.ts`, `test/unit/lastPlayed.test.ts`

**Interfaces:**
- Consumes: `SpiderData`, `SpiderStatKey` from `src/shared/spider.ts`; `SPIDER_AXES` from `src/shared/spiderAxes.ts`; `LastPlayed` from `src/shared/lastPlayed.ts`.
- Produces:
  - `lastPlayedDate(lp: LastPlayed): string` returning e.g. `"Oct 12"`.
  - `export const MOVE_THRESHOLD = 5; LEAD_THRESHOLD = 3; ARROW_THRESHOLD = 8; TOP_MOVES = 6;`
  - `export type VerdictKind = "up" | "cool" | "steady" | "absent" | "none";`
  - `export interface Verdict { kind: VerdictKind; grade: string | null; headline: string; sub: string; }`
  - `export function computeVerdict(data: SpiderData): Verdict`
  - `export interface Move { key: SpiderStatKey; delta: number; }`
  - `export interface MovesResult { compare: "L5" | "L10"; moves: Move[]; }`
  - `export function movesFor(data: SpiderData, limit?: number): MovesResult | null`
  - `export function axisDelta(data: SpiderData, key: SpiderStatKey): number | null` (L5 minus Season percentile, `null` if either is missing; the chart uses it for arrows)

Rules (from the spec):
- Per axis `d = L5 percentile - Season percentile`, using the stored percentiles (TOV is already inverted). Axes where either percentile is not a finite number are skipped; `total` is the number kept.
- Up when `d >= 5`, down when `d <= -5`, else same.
- Order of checks: `lastPlayed?.old` gives `absent`; then Season or L5 slice `null` gives `none`; then `ups - downs >= 3` gives `up`, `downs - ups >= 3` gives `cool`, else `steady`.
- Copy (exact):
  - up: grade `▲ ${ups}/${total}`, headline `Trending up`, sub `Last 5 up on ${ups} of ${total} stats, down on ${downs}`
  - cool: grade `▼ ${downs}/${total}`, headline `Cooling off`, sub `Last 5 down on ${downs} of ${total} stats, up on ${ups}`
  - steady, no ups and no downs: grade `= ${same}/${total}`, headline `Steady`, sub `Last 5 about the same as his season on ${same} of ${total}`
  - steady, mixed: same grade and headline, sub `Mixed: up on ${ups}, down on ${downs}, ${same} about the same`
  - absent: grade `null`, headline `Back from absence`, sub `Last 5 are from before ${lastPlayedDate(lp)}`
  - none: grade `null`, headline `Not enough games yet`, sub `""`
- `movesFor`: compare L5 to Season; if L5 is `null` but L10 is not, compare L10 to Season; if Season is `null` or both are `null`, return `null`. Return the `limit` (default `TOP_MOVES`) axes with the largest `|delta|`, largest first, ties in `SPIDER_AXES` order, skipping axes with a missing percentile.

- [ ] **Step 1: Write the failing tests**

`test/unit/verdict.test.ts` (node environment). Build data with a helper that takes season and L5 percentile arrays in `SPIDER_AXES` order (`FG3M, PTS, REB, AST, STL, BLK, TOV, TS_PCT, USG_PCT`):

```ts
import { describe, expect, it } from "vitest";
import { computeVerdict, movesFor, axisDelta } from "../../src/shared/verdict.js";
import { SPIDER_AXES } from "../../src/shared/spiderAxes.js";
import type { SpiderData, WindowSlice } from "../../src/shared/spider.js";

function slice(pcts: (number | undefined)[]): WindowSlice {
  const percentiles: WindowSlice["percentiles"] = {};
  SPIDER_AXES.forEach((a, i) => { const v = pcts[i]; if (v !== undefined) percentiles[a.key] = v; });
  return { values: {}, percentiles, ranks: {}, n: {}, leagueAvg: {} };
}
function data(season: (number | undefined)[] | null, l5: (number | undefined)[] | null, extra: Partial<SpiderData> = {}): SpiderData {
  return { name: "P", team: "ATL", position: "F", perMode: "PerGame",
    windows: { season: season && slice(season), L10: null, L5: l5 && slice(l5) }, ...extra };
}
const UP_S = [55, 80, 88, 78, 75, 60, 30, 62, 79];
const UP_5 = [74, 72, 94, 88, 58, 68, 52, 76, 72]; // d = 19,-8,6,10,-17,8,22,14,-7

describe("computeVerdict", () => {
  it("trending up when ups beat downs by 3", () => {
    expect(computeVerdict(data(UP_S, UP_5))).toEqual({ kind: "up", grade: "▲ 6/9", headline: "Trending up", sub: "Last 5 up on 6 of 9 stats, down on 3" });
  });
  it("cooling off when downs beat ups by 3", () => {
    const v = computeVerdict(data([70,82,55,50,60,45,55,68,80], [48,66,50,44,52,47,40,52,78]));
    expect(v).toEqual({ kind: "cool", grade: "▼ 7/9", headline: "Cooling off", sub: "Last 5 down on 7 of 9 stats, up on 0" });
  });
  it("steady with every stat about the same", () => {
    const v = computeVerdict(data([62,66,40,48,72,45,78,64,52], [65,64,43,46,70,47,75,66,51]));
    expect(v).toEqual({ kind: "steady", grade: "= 9/9", headline: "Steady", sub: "Last 5 about the same as his season on 9 of 9" });
  });
  it("steady but mixed spells out ups and downs", () => {
    // 4 up (+10), 2 down (-10), 3 same
    const v = computeVerdict(data([50,50,50,50,50,50,50,50,50], [60,60,60,60,40,40,50,50,50]));
    expect(v.kind).toBe("steady");
    expect(v.sub).toBe("Mixed: up on 4, down on 2, 3 about the same");
    expect(v.grade).toBe("= 3/9");
  });
  it("counts a move of exactly 5 and ignores 4", () => {
    const v = computeVerdict(data([50,50,50,50,50,50,50,50,50], [55,55,55,54,54,54,54,54,54]));
    expect(v.kind).toBe("up");
    expect(v.grade).toBe("▲ 3/9");
  });
  it("leaves out a stat missing in either window", () => {
    const l5 = [...UP_5]; l5[8] = undefined;
    expect(computeVerdict(data(UP_S, l5)).grade).toBe("▲ 6/8");
  });
  it("back from absence beats every other rule", () => {
    const v = computeVerdict(data(UP_S, UP_5, { lastPlayed: { date: "2026-10-12T00:00:00", daysAgo: 21, teamGamesSince: 9, old: true } }));
    expect(v).toEqual({ kind: "absent", grade: null, headline: "Back from absence", sub: "Last 5 are from before Oct 12" });
  });
  it("not enough games when Season or L5 is missing", () => {
    expect(computeVerdict(data(UP_S, null))).toEqual({ kind: "none", grade: null, headline: "Not enough games yet", sub: "" });
    expect(computeVerdict(data(null, UP_5)).kind).toBe("none");
  });
});

describe("movesFor", () => {
  it("returns the six largest moves, largest first", () => {
    const r = movesFor(data(UP_S, UP_5))!;
    expect(r.compare).toBe("L5");
    expect(r.moves.map((m) => [m.key, m.delta])).toEqual([
      ["TOV", 22], ["FG3M", 19], ["STL", -17], ["TS_PCT", 14], ["AST", 10], ["PTS", -8],
    ]);
  });
  it("breaks ties in axis order", () => {
    const r = movesFor(data([50,50,50,50,50,50,50,50,50], [60,40,60,50,50,50,50,50,50]), 3)!;
    expect(r.moves.map((m) => m.key)).toEqual(["FG3M", "PTS", "REB"]);
  });
  it("falls back to L10 when L5 is missing", () => {
    const d = data(UP_S, null); d.windows.L10 = slice(UP_5);
    expect(movesFor(d)!.compare).toBe("L10");
  });
  it("is null without Season", () => {
    expect(movesFor(data(null, UP_5))).toBeNull();
  });
  it("skips a stat missing in either window", () => {
    const l5 = [...UP_5]; l5[6] = undefined;
    expect(movesFor(data(UP_S, l5))!.moves.map((m) => m.key)).not.toContain("TOV");
  });
});

describe("axisDelta", () => {
  it("is L5 minus Season, or null when either is missing", () => {
    expect(axisDelta(data(UP_S, UP_5), "TOV")).toBe(22);
    expect(axisDelta(data(UP_S, null), "TOV")).toBeNull();
  });
});
```

Add to `test/unit/lastPlayed.test.ts`:

```ts
it("lastPlayedDate gives the short calendar date", () => {
  expect(lastPlayedDate(lp(21))).toBe("Oct 12");
  expect(lastPlayedDate({ ...lp(21), date: "2026-11-01T00:00:00" })).toBe("Nov 1");
});
```

(and import `lastPlayedDate` alongside `lastPlayedText`).

- [ ] **Step 2: Run to verify they fail**

Run: `npx vitest run test/unit/verdict.test.ts test/unit/lastPlayed.test.ts`
Expected: FAIL, cannot find `../../src/shared/verdict.js` and `lastPlayedDate` is not exported.

- [ ] **Step 3: Implement `lastPlayedDate` and `src/shared/verdict.ts`**

`lastPlayedDate` reads month and day from the string (as `lastPlayedText` already does, no timezone shift); `lastPlayedText` then uses it. `verdict.ts` follows the rules above.

- [ ] **Step 4: Run to verify they pass**

Run: `npx vitest run test/unit/verdict.test.ts test/unit/lastPlayed.test.ts`
Expected: PASS (all existing `lastPlayedText` tests still pass).

- [ ] **Step 5: Commit**

```bash
git add src/shared/verdict.ts src/shared/lastPlayed.ts test/unit/verdict.test.ts test/unit/lastPlayed.test.ts
git commit -m "feat: verdict and biggest-moves logic for the radar card"
```

---

### Task 2: Pinned card placement

**Files:**
- Create: `src/ui/radarPlacement.ts`
- Test: `test/unit/radarPlacement.test.ts`

**Interfaces:**
- Produces:
  - `export const PORTRAIT_WIDTH = 352; export const LANDSCAPE_WIDTH = 660; export const EDGE_MARGIN = 8;`
  - `export interface Placement { layout: "landscape" | "portrait"; left: number; }`
  - `export function pinnedPlacement(cardLeft: number, viewportWidth: number): Placement` where `cardLeft` is the portrait card's left edge in viewport pixels.

Rule: landscape at `cardLeft` if `cardLeft + 660 <= viewportWidth - 8`; else landscape growing left, keeping the portrait card's right edge (`left = cardLeft + 352 - 660`), if that `left >= 8`; else portrait at `cardLeft`.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from "vitest";
import { pinnedPlacement } from "../../src/ui/radarPlacement.js";

describe("pinnedPlacement", () => {
  it("grows right when there is room", () => {
    expect(pinnedPlacement(100, 1400)).toEqual({ layout: "landscape", left: 100 });
  });
  it("grows left when the right side is too tight", () => {
    expect(pinnedPlacement(1000, 1400)).toEqual({ layout: "landscape", left: 692 });
  });
  it("stays portrait when neither side fits", () => {
    expect(pinnedPlacement(200, 680)).toEqual({ layout: "portrait", left: 200 });
  });
  it("treats the 8px edge margin as the limit", () => {
    expect(pinnedPlacement(732, 1400).layout).toBe("landscape");
    expect(pinnedPlacement(732, 1400).left).toBe(732);
    expect(pinnedPlacement(733, 1400).left).toBe(425);
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run test/unit/radarPlacement.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement `pinnedPlacement` in `src/ui/radarPlacement.ts`**

- [ ] **Step 4: Run to verify it passes**

Run: `npx vitest run test/unit/radarPlacement.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/ui/radarPlacement.ts test/unit/radarPlacement.test.ts
git commit -m "feat: decide where the pinned radar card opens"
```

---

### Task 3: Bundle the Barlow fonts

**Files:**
- Create: `public/fonts/barlow-latin-400-normal.woff2`, `barlow-latin-500-normal.woff2`, `barlow-latin-600-normal.woff2`, `barlow-latin-700-normal.woff2`, `barlow-condensed-latin-700-normal.woff2`, `barlow-condensed-latin-800-normal.woff2`, `public/fonts/OFL.txt`
- Create: `src/ui/radar-fonts.ts`
- Modify: `manifest.json` (add `web_accessible_resources`), `vite.config.ts` (jsdom glob), `CLAUDE.md` (gotcha)
- Test: `test/unit/radar-fonts.test.ts`

**Interfaces:**
- Produces:
  - `export const FONT_BODY = "'HoopRadar Barlow', Barlow, system-ui, sans-serif";`
  - `export const FONT_DISPLAY = "'HoopRadar Barlow Condensed', 'Barlow Condensed', 'Arial Narrow', sans-serif";`
  - `export function ensureRadarFonts(doc?: Document): void` adds one `<style id="hoopradar-fonts">` to `doc.head` with six `@font-face` rules, URLs from `chrome.runtime.getURL("public/fonts/<file>")`. Calling it again does nothing. If `chrome?.runtime?.getURL` is missing, it does nothing.

The family names are prefixed with `HoopRadar` so they never collide with fonts Yahoo loads. Use `font-display: swap`.

- [ ] **Step 1: Download the fonts (approved by the owner on 2026-12-05)**

```bash
mkdir -p public/fonts
for w in 400 500 600 700; do curl -fsSL -o public/fonts/barlow-latin-$w-normal.woff2 https://cdn.jsdelivr.net/fontsource/fonts/barlow@latest/latin-$w-normal.woff2; done
for w in 700 800; do curl -fsSL -o public/fonts/barlow-condensed-latin-$w-normal.woff2 https://cdn.jsdelivr.net/fontsource/fonts/barlow-condensed@latest/latin-$w-normal.woff2; done
curl -fsSL -o public/fonts/OFL.txt https://raw.githubusercontent.com/google/fonts/main/ofl/barlow/OFL.txt
ls -l public/fonts && head -c 4 public/fonts/barlow-latin-400-normal.woff2 | od -c | head -1
```

Expected: six `.woff2` files of roughly 15 to 30 KB each, each starting with `wOF2`, and `OFL.txt` naming "The Barlow Project Authors".

- [ ] **Step 2: Write the failing test** (jsdom; add `["test/unit/radar-fonts.test.ts", "jsdom"]` to `vite.config.ts`)

```ts
import { afterEach, describe, expect, it, vi } from "vitest";
import { ensureRadarFonts } from "../../src/ui/radar-fonts.js";

describe("ensureRadarFonts", () => {
  afterEach(() => { document.head.innerHTML = ""; vi.unstubAllGlobals(); });

  it("adds six font faces once, with extension URLs", () => {
    vi.stubGlobal("chrome", { runtime: { getURL: (p: string) => `chrome-extension://x/${p}` } });
    ensureRadarFonts(); ensureRadarFonts();
    const styles = document.head.querySelectorAll("style#hoopradar-fonts");
    expect(styles.length).toBe(1);
    const css = styles[0]!.textContent!;
    expect(css.match(/@font-face/g)!.length).toBe(6);
    expect(css).toContain("chrome-extension://x/public/fonts/barlow-condensed-latin-800-normal.woff2");
    expect(css).toContain("'HoopRadar Barlow Condensed'");
  });

  it("does nothing without chrome.runtime", () => {
    vi.stubGlobal("chrome", {});
    ensureRadarFonts();
    expect(document.head.querySelector("#hoopradar-fonts")).toBeNull();
  });
});
```

- [ ] **Step 3: Run to verify it fails**

Run: `npx vitest run test/unit/radar-fonts.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 4: Implement `src/ui/radar-fonts.ts` and expose the files in `manifest.json`**

```json
"web_accessible_resources": [
  {
    "resources": ["public/fonts/*.woff2"],
    "matches": ["https://basketball.fantasysports.yahoo.com/*"]
  }
]
```

- [ ] **Step 5: Run to verify it passes, then check the build output**

Run: `npx vitest run test/unit/radar-fonts.test.ts && npm run build && node -e "const m=require('./dist/manifest.json');console.log(JSON.stringify(m.web_accessible_resources))" && ls dist/public/fonts`
Expected: tests PASS; the built manifest lists the fonts (crxjs may expand or keep the glob) and `dist/public/fonts` holds the six files plus `OFL.txt`. If crxjs drops the glob, list the six files explicitly in the manifest instead.

- [ ] **Step 6: Add the gotcha to `CLAUDE.md` (Technical gotchas)**

One paragraph: Chrome ignores `@font-face` declared inside a shadow root, so the radar card's fonts are declared once in Yahoo's document by `ensureRadarFonts` (`src/ui/radar-fonts.ts`), served from `public/fonts` through `web_accessible_resources`, under `HoopRadar`-prefixed family names so they cannot clash with Yahoo's own fonts.

- [ ] **Step 7: Commit**

```bash
git add public/fonts src/ui/radar-fonts.ts test/unit/radar-fonts.test.ts manifest.json vite.config.ts CLAUDE.md
git commit -m "feat: bundle Barlow fonts for the radar card"
```

---

### Task 4: Restyle the radar chart

**Files:**
- Modify: `src/ui/spider-chart.ts`
- Test: `test/unit/spider-chart.test.ts`

**Interfaces:**
- Consumes: `axisDelta`, `ARROW_THRESHOLD` from Task 1; `FONT_BODY` from Task 3.
- Produces: `renderSpiderChart(data: SpiderData | null, activeAxisKey?: SpiderStatKey | null): SVGSVGElement` (same signature), and `export const WINDOW_COLORS` keyed `season | L10 | L5` with `{ line, fill, text }` for the tooltip legend and the moves table.

Values (spec):
- Size `324 x 320`, centre `(162, 162)`, radius `82`.
- Gridlines: 4 rings at 25/50/75/100 in `#d2d9ce`, the 50 ring dashed `3 3`, outer ring `1.3`px. Spokes `#d2d9ce`; an active spoke uses `#3b6ea8` at `1.5`px.
- `WINDOW_COLORS`: season `{ line: "#9aa69f", fill: "rgba(150,165,155,.14)", text: "#7d8982" }`, L10 `{ line: "#e0a030", fill: "rgba(224,160,48,.16)", text: "#9a6408" }`, L5 `{ line: "#2f63a3", fill: "rgba(47,99,163,.26)", text: "#1f4f8a" }`.
- Polygons: season dashed `4 3` at `1.5`px, L10 `1.6`px, L5 `2.4`px, plus an L5 dot `r=2.8` at each point (`data-role="l5-dot"`).
- Axis label in `#2c3631`, 11.5px bold, font `FONT_BODY`. When `|axisDelta| >= 8` append a `<tspan data-role="axis-arrow" data-dir="up|down">` with ` ▲` in `#2f7d46` or ` ▼` in `#b8473d`, 10px. Active label keeps `data-active="1"` (bold, `#3b6ea8`).
- Stacked values: Season, L10, L5 in the `text` colours, 10.5px, L5 bold; keep `data-role="axis-value"` and `data-window`.
- Loading text colour `#66716b`.

- [ ] **Step 1: Update the tests first**

In `test/unit/spider-chart.test.ts`: change the gridline count from 5 to 4, and add:

```ts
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

it("shows '-' style placeholders for a missing L10 window", () => {
  const d = { ...fullData, windows: { ...fullData.windows, L10: null } };
  const svg = renderSpiderChart(d);
  expect(svg.querySelector('polygon[data-window="L10"]')).toBeNull();
  const l10 = svg.querySelector("text[data-role='axis-value'][data-window='L10']");
  expect(l10!.textContent).toBe(formatAxisValue("PTS", null)); // the existing placeholder
});
```

Import `formatAxisValue` from `../../src/shared/spiderAxes.js` for that test. Keep the existing label test: the TO axis label text is still `TO↓` (arrows live in a child `tspan`, so read the label with its first text node, or change the assertion to `startsWith`). The missing-value placeholder comes from the existing `formatAxisValue` and is not changed by this plan.

- [ ] **Step 2: Run to verify the new tests fail**

Run: `npx vitest run test/unit/spider-chart.test.ts`
Expected: FAIL on the gridline count, arrows, dash and dots.

- [ ] **Step 3: Restyle `src/ui/spider-chart.ts` with the values above**

Keep every existing `data-role` and the axis hit-areas. Use `axisDelta` for the arrows.

- [ ] **Step 4: Run to verify they pass**

Run: `npx vitest run test/unit/spider-chart.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/ui/spider-chart.ts test/unit/spider-chart.test.ts
git commit -m "feat: Sage colours, arrows and new window colours on the radar"
```

---

### Task 5: Biggest moves table

**Files:**
- Create: `src/ui/moves-table.ts`
- Modify: `vite.config.ts` (jsdom glob)
- Test: `test/unit/moves-table.test.ts`

**Interfaces:**
- Consumes: `movesFor`, `TOP_MOVES` (Task 1); `WINDOW_COLORS` (Task 4); `SPIDER_AXES`, `formatAxisValue` (`src/shared/spiderAxes.ts`).
- Produces: `export function renderMovesTable(data: SpiderData): HTMLTableElement | null` returning `null` when `movesFor` is `null`.

Markup and values:
- `<table data-role="moves">` with header cells `Biggest moves | Szn | L10 | L5 | L5 vs Szn` (the last header reads `L10 vs Szn` when `compare` is `"L10"`, and the third numeric column header then reads `L10` and the L5 column is dropped).
- One `<tr data-role="move" data-key="<key>">` per move: label (`SPIDER_AXES` label, bold), Season value, L10 value (class `l10`), L5 value (class `l5`), then a cell holding `<div class="bar"><i class="p|m"></i><b class="p|m" data-v="<delta>">+22</b></div>`. Values use `formatAxisValue`; a `null` slice gives `-` (plain hyphen).
- Bar width in px: `Math.min(26, Math.round(Math.abs(delta) * 1.1 * 10) / 10)`, set as `style.width` (rounded so `22` gives `24.2px`, not a float tail). Positive class `p`, negative `m`. Label text `+22` or `-17`.
- Styling (in the tooltip stylesheet, Task 6): bar 104px wide, centred, centre line `#b8c2b3`; `p` bars `#4f9a63` growing right with label `#2f7d46` at the right end; `m` bars `#c45a4f` growing left with label `#b8473d` at the left end; L10 text `#9a6408`, L5 text `#1f4f8a` bold, Season `#66716b`.

- [ ] **Step 1: Write the failing test** (jsdom; add the glob)

```ts
import { describe, expect, it } from "vitest";
import { renderMovesTable } from "../../src/ui/moves-table.js";
// reuse the slice()/data() helpers from verdict.test.ts by copying them here, with values:
// season.values PTS 19.6, L10.values PTS 18.9, L5.values PTS 17.8; TOV 3.0 / 2.8 / 2.4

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
    // a +40 move
    expect((renderMovesTable(bigMove)!.querySelector(".bar i") as HTMLElement).style.width).toBe("26px");
  });
  it("shows '-' for a missing L10 window", () => {
    const t = renderMovesTable({ ...sample, windows: { ...sample.windows, L10: null } })!;
    expect(t.querySelector("tr[data-role='move'] .l10")!.textContent).toBe("-");
  });
  it("compares L10 with Season when L5 is missing", () => {
    const t = renderMovesTable({ ...sample, windows: { ...sample.windows, L5: null } })!;
    expect(t.querySelector("thead")!.textContent).toContain("L10 vs Szn");
  });
  it("is null without Season data", () => {
    expect(renderMovesTable({ ...sample, windows: { ...sample.windows, season: null } })).toBeNull();
  });
});
```

The implementer fills `sample` with the Task 1 trending-up percentiles plus the raw values listed in the spec's mockup, and `bigMove` with one axis moving +40.

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run test/unit/moves-table.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement `renderMovesTable` in `src/ui/moves-table.ts`**

- [ ] **Step 4: Run to verify it passes**

Run: `npx vitest run test/unit/moves-table.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/ui/moves-table.ts test/unit/moves-table.test.ts vite.config.ts
git commit -m "feat: biggest moves table for the pinned radar card"
```

---

### Task 6: New card layout in the tooltip controller

**Files:**
- Modify: `src/ui/spider-tooltip.ts`
- Test: `test/unit/spider-tooltip.test.ts`

**Interfaces:**
- Consumes: `computeVerdict` (Task 1), `pinnedPlacement`, `PORTRAIT_WIDTH`, `LANDSCAPE_WIDTH` (Task 2), `ensureRadarFonts`, `FONT_BODY`, `FONT_DISPLAY` (Task 3), `renderSpiderChart`, `WINDOW_COLORS` (Task 4), `renderMovesTable` (Task 5).
- Produces (used by Task 7): inside the shadow root, `.slab` with class `pinned` and either `landscape` or `portrait` when pinned; `[data-role="verdict"]`, `[data-role="window"]`, `[data-role="table"]` (wrapper of the moves table), `[data-role="strip"]`, `[data-role="foot"]`, `[data-role="close"]`, `[data-role="hint"]`. Keep `[data-role="name"]`, `[data-role="sub"]`, `[data-role="last-played"]`, `[data-role="body"]` and `.legend [data-window]`.

This task changes structure and styles with no animation (Task 7 adds it). Layout and values:
- Call `ensureRadarFonts()` in `mount`.
- Slab: width `PORTRAIT_WIDTH` (or `LANDSCAPE_WIDTH` when pinned landscape), padding 10px, radius 16px, background `linear-gradient(160deg, #eef1eb, #c9d0c6 55%, #e3e7e0)`, shadow `0 14px 34px rgba(30,40,35,.25), inset 0 0 0 1px rgba(0,0,0,.14)`, font `FONT_BODY`, text `#2c3631`.
- Plate: `#2c3631`, radius 8px, padding `10px 40px 11px 14px`; sub line 10px bold uppercase, letter-spacing `.14em`, `#a9b4ad` (keep today's text `TEAM · POS · PER MODE`); name `FONT_DISPLAY` 800 27px `#edf0ea`; last-played line inside the plate in `#f0c35a`, 11px. Close button at the plate's top right, `#a9b4ad`, pinned only.
- Card: border `4px solid #3b6ea8`, radius 10px, background `#f6f8f3`, CSS grid. Portrait areas `"verdict" "window"` (plus `"table" "foot"` when pinned portrait). Landscape: columns `324px 1fr`, areas `"window verdict" "window table" "window foot"`, right column cells have a `1px solid #d2d9ce` left border.
- Verdict: background, box and headline colours per kind from the spec table (`up` `#dcefe0` / `#2f7d46` / `#1f5a33`; `cool` `#f6dedb` / `#b8473d` / `#8a2f27`; `steady`, `absent`, `none` `#e6e9e4` / `#66716b` / `#3f4a45`), `border-bottom: 2px solid #3b6ea8`. Grade box 46x40, radius 6px, count in `FONT_DISPLAY` 800 15px and a small `L5` under it; no box when `grade` is `null`. Headline `FONT_DISPLAY` 800 20px uppercase; sub 11.5px `#4c5752`. Set `data-kind` on the verdict element. Before data arrives, the verdict shows only a pulsing `Loading...` (reuse `data-role="loading"` styling).
- Window: radial `#fbfcf9` to `#edf0ea`; legend below with a dashed-outline swatch for Season and solid `WINDOW_COLORS` swatches for L10 and L5; dimming as today. Hover only: hint line `Click the name to pin and see the biggest moves` (11px `#66716b`).
- Table wrapper and footnote (pinned only). Footnote text: `Bar and number: change in league percentile. TO counts as better when lower.` While an axis is selected, the strip replaces the footnote in the `foot` area; with no axis selected, the footnote shows and the strip is hidden. Strip colours move to the light theme (labels `#66716b`, player value `#1f4f8a`).
- Message states (no mapping, fetch failed): unchanged text, shown in the window area, verdict hidden.
- Placement on pin: `pinnedPlacement(cardLeftInViewport, window.innerWidth)`; set `host.style.left` to `window.scrollX + placement.left` and add the `landscape` or `portrait` class.
- Pinning while a hover card for the same player is open upgrades that card in place (adds `pinned`, close, table, foot, strip) instead of remounting; otherwise `mount(anchor, true)` as today. Task 7 animates the upgrade.
- Closing (X, ESC, click outside, pinning another player): removes the card as today (Task 7 adds the fade).
- `onPerModeChange` refetches as today and re-renders the verdict, chart, legend and table, keeping `activeAxisKey`. `onWindowChange` only re-renders the strip, as today (nothing in the table or verdict depends on the window).

- [ ] **Step 1: Update and add tests in `test/unit/spider-tooltip.test.ts`**

Keep every existing test, adjusting selectors only where markup moved (for example the close button). Add:

```ts
it("shows the verdict banner after data arrives", async () => {
  const root = await openWith(trendingUpData);
  const v = root.querySelector('[data-role="verdict"]')!;
  expect(v.getAttribute("data-kind")).toBe("up");
  expect(v.textContent).toContain("Trending up");
  expect(v.textContent).toContain("▲ 6/9");
});

it("the hover preview has no table, no close button, and shows the hint", async () => {
  const root = await openWith(trendingUpData);
  expect(root.querySelector('[data-role="table"] table')).toBeNull();
  expect(root.querySelector('[data-role="close"]')).toBeNull();
  expect(root.querySelector('[data-role="hint"]')).not.toBeNull();
});

it("pinning an open preview upgrades the same card to landscape with the moves table", async () => {
  Object.defineProperty(window, "innerWidth", { value: 1400, configurable: true });
  const root = await openWith(trendingUpData);
  click();
  await vi.waitFor(() => expect(root.querySelector(".slab")!.classList.contains("pinned")).toBe(true));
  expect(document.querySelectorAll(".hoopradar-spider-host").length).toBe(1);
  expect(root.querySelector(".slab")!.classList.contains("landscape")).toBe(true);
  expect(root.querySelectorAll('tr[data-role="move"]').length).toBe(6);
});

it("stays portrait with the table when the window is too narrow", async () => {
  Object.defineProperty(window, "innerWidth", { value: 600, configurable: true });
  click();
  await vi.waitFor(() => {
    const slab = document.querySelector(".hoopradar-spider-host")!.shadowRoot!.querySelector(".slab")!;
    expect(slab.classList.contains("portrait")).toBe(true);
    expect(slab.querySelectorAll('tr[data-role="move"]').length).toBeGreaterThan(0);
  });
});

it("shows back from absence instead of a verdict", async () => {
  const root = await openWith({ ...trendingUpData, lastPlayed: { date: "2026-10-12T00:00:00", daysAgo: 21, teamGamesSince: 9, old: true } });
  expect(root.querySelector('[data-role="verdict"]')!.getAttribute("data-kind")).toBe("absent");
  expect(root.querySelector('[data-role="verdict"]')!.textContent).toContain("Last 5 are from before Oct 12");
});

it("keeps the card pinned with the table and open strip after a per-mode change", async () => {
  click();
  const root = await vi.waitFor(() => document.querySelector(".hoopradar-spider-host")!.shadowRoot!);
  await vi.waitFor(() => expect(root.querySelectorAll('tr[data-role="move"]').length).toBe(6));
  root.querySelector<SVGCircleElement>("circle[data-axis-key='PTS']")!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  controller.onPerModeChange();
  await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(2));
  expect(root.querySelector(".slab")!.classList.contains("pinned")).toBe(true);
  expect(root.querySelectorAll('tr[data-role="move"]').length).toBe(6);
  expect(root.querySelector('[data-role="strip"]')!.textContent).toContain("Rank");
});
```

`trendingUpData` is a `SpiderData` with all nine axes, using the Task 1 trending-up percentiles in every slice (L10 between Season and L5). Reset `window.innerWidth` in `afterEach`.

- [ ] **Step 2: Run to verify the new tests fail**

Run: `npx vitest run test/unit/spider-tooltip.test.ts`
Expected: the new tests FAIL (no verdict, no slab, no table); existing ones may fail on moved selectors until Step 3.

- [ ] **Step 3: Rebuild the card markup, styles and pin/upgrade flow in `src/ui/spider-tooltip.ts`**

- [ ] **Step 4: Run to verify all tooltip tests pass**

Run: `npx vitest run test/unit/spider-tooltip.test.ts`
Expected: PASS, including every pre-existing test.

- [ ] **Step 5: Full check and commit**

Run: `npm run typecheck && npm test && npm run build`
Expected: all pass.

```bash
git add src/ui/spider-tooltip.ts test/unit/spider-tooltip.test.ts
git commit -m "feat: Sage slab radar card with verdict, portrait preview and landscape pin"
```

---

### Task 7: The glide

**Files:**
- Create: `src/ui/radar-glide.ts`
- Modify: `src/ui/spider-tooltip.ts`, `vite.config.ts` (jsdom glob)
- Test: `test/unit/radar-glide.test.ts`, `test/unit/spider-tooltip.test.ts`

**Interfaces:**
- Consumes: the Task 6 shadow-root roles and classes.
- Produces:
  - `export function motionAllowed(): boolean` (false when `matchMedia("(prefers-reduced-motion: reduce)").matches`, or when `Element.prototype.animate` is missing, as in jsdom; a missing `matchMedia` counts as no reduce preference).
  - `export function glideToPinned(root: ShadowRoot, applyPinned: () => void): Promise<void>` measures `.slab`, `[data-role="verdict"]` and `[data-role="window"]`, calls `applyPinned()` (the Task 6 upgrade), measures again, animates the difference, then runs the extras. When motion is not allowed it only calls `applyPinned()`.
  - `export function dropInRows(root: ShadowRoot, delayMs: number): void`
  - `export function fadeOutAndRemove(host: HTMLElement): Promise<void>` (removes at once when motion is not allowed).

Timings (spec): shape change 560ms with `cubic-bezier(.22,1.18,.36,1)` on the slab's width and height and on translate for the verdict and window (FLIP); sheen sweeps once starting 120ms in, 900ms long (a pseudo-element on the slab, toggled by a class); grade box pops 1 to 1.14 to 1 over 420ms starting 260ms in; rows drop in from 300ms: fade plus 6px slide, 260ms each, 55ms apart; each bar grows from the centre line (scaleX 0 to 1, origin left for `p`, right for `m`) over 420ms with the spring curve, 80ms after its row; each number counts up from 0 to `data-v` over 450ms with ease-out cubic; footnote fades in last. Closing fade: opacity 1 to 0 over 150ms, then remove.

- [ ] **Step 1: Write the failing tests**

`test/unit/radar-glide.test.ts` (jsdom, add the glob):

```ts
import { describe, expect, it, vi } from "vitest";
import { motionAllowed, glideToPinned, fadeOutAndRemove } from "../../src/ui/radar-glide.js";

describe("radar glide", () => {
  it("motion is off when the user asks for reduced motion", () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("reduce") }));
    Element.prototype.animate = vi.fn() as never;
    expect(motionAllowed()).toBe(false);
    vi.unstubAllGlobals();
    delete (Element.prototype as { animate?: unknown }).animate; // jsdom has none; keep later tests motion-free
  });
  it("without motion, glideToPinned just applies the pinned layout", async () => {
    const host = document.createElement("div");
    const root = host.attachShadow({ mode: "open" });
    root.innerHTML = '<div class="slab"></div>';
    const apply = vi.fn();
    await glideToPinned(root, apply);
    expect(apply).toHaveBeenCalledOnce();
  });
  it("without motion, fadeOutAndRemove removes the host at once", async () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    await fadeOutAndRemove(host);
    expect(host.isConnected).toBe(false);
  });
});
```

In `test/unit/spider-tooltip.test.ts` add:

```ts
it("pinning a second player mid-glide leaves exactly one card", async () => {
  const second = makeRow("7777"); document.body.appendChild(second.table);
  // controller watches row.table only; reuse it by moving the second anchor into row.table's cell
  row.table.querySelector("td")!.appendChild(second.anchor);
  await openWith(trendingUpData);
  click();
  second.anchor.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  await vi.waitFor(() => expect(document.querySelectorAll(".hoopradar-spider-host").length).toBe(1));
});
```

- [ ] **Step 2: Run to verify they fail**

Run: `npx vitest run test/unit/radar-glide.test.ts test/unit/spider-tooltip.test.ts`
Expected: radar-glide FAILS (module not found).

- [ ] **Step 3: Implement `src/ui/radar-glide.ts` and wire it**

In `spider-tooltip.ts`: the in-place upgrade runs through `glideToPinned`; a fresh pinned mount calls `dropInRows(root, 0)` once data renders; `onPerModeChange` re-render calls `dropInRows(root, 0)`; every close path goes through `fadeOutAndRemove`, and `dismiss()` clears `openCard` immediately so a new card can mount while the old one fades (the old host must not be reused). Cancel running animations on a card that is being dismissed.

- [ ] **Step 4: Run to verify they pass**

Run: `npx vitest run test/unit/radar-glide.test.ts test/unit/spider-tooltip.test.ts`
Expected: PASS.

- [ ] **Step 5: Full check and commit**

Run: `npm run typecheck && npm test && npm run build`
Expected: all pass.

```bash
git add src/ui/radar-glide.ts src/ui/spider-tooltip.ts test/unit/radar-glide.test.ts test/unit/spider-tooltip.test.ts vite.config.ts
git commit -m "feat: glide from hover preview to pinned radar card"
```

---

### Task 8: Smoke checklist and live check

**Files:**
- Modify: `docs/SMOKE.md` (sections 10 and 11, new section 14)

- [ ] **Step 1: Update `docs/SMOKE.md`**

- Section 10: the card is the Sage slab; hover shows name plate, verdict, radar and hint; pinning widens it to landscape with the moves table; legend colours are Season grey dashed, L10 amber, L5 blue.
- Section 11: the axis strip appears at the bottom right of the pinned card, in place of the footnote.
- New section 14 "Radar card verdict and glide":
  1. A player trending up shows a green banner `▲ n/9 TRENDING UP`; one cooling off a red `▼ n/9`; a flat one a grey `= n/9 STEADY` (mixed ones read `Mixed: up on ...`).
  2. A player out for more than two weeks shows a grey `BACK FROM ABSENCE` banner, `Last 5 are from before <date>`, and the last-played line in the plate.
  3. Pin near the right edge of the window: the card grows to the left. Narrow the window under about 700px and pin: it stays portrait with the table under the radar.
  4. The glide: the case springs wider, the banner slides right, a sheen passes, the rows drop in and the numbers count up. X, ESC and clicking outside fade the card out.
  5. Turn on reduced motion in the OS: pinning and closing switch instantly.
  6. In DevTools, the name and headline use `HoopRadar Barlow Condensed` (Computed, Rendered Fonts), not a fallback.

- [ ] **Step 2: Full check**

Run: `npm run typecheck && npm test && npm run build`
Expected: all pass.

- [ ] **Step 3: Live check with the owner**

Ask the owner to reload the unpacked extension and run SMOKE sections 10, 11 and 14 on Players and My Team. Fix anything found before committing.

- [ ] **Step 4: Commit**

```bash
git add docs/SMOKE.md
git commit -m "docs: smoke steps for the radar card redesign"
```
