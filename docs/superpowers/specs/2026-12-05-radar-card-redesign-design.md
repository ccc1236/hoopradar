# Radar card redesign - design

Date: 2026-12-05
Status: mockups approved 2026-12-05; owner answered the builder check 2026-12-05

Approved mockup: `.superpowers/brainstorm/radar-card-redesign-v9-verdicts.html` (local, gitignored). Earlier rounds (v1 to v8, colours in `radar-card-colors-v7.html`) are in the same folder and are superseded by v9.

## Intent

The radar card (the hover preview and click-to-pin popup on player names, `src/ui/spider-tooltip.ts` and `src/ui/spider-chart.ts`) shows the right data, but nothing on it tells the user what to do. The owner wants a **fresh coat, not a rethink of the data**: the same stats, presented so that a GM who opens the card **feels they need to act** (pick up, drop, start, sit).

The look comes from the owner's other sites: the trading-card slab from hhsckl (grey case, label, dark name plate) and the colours and type of fNBA2K's "Sage" theme (soft green-grey paper, court blue lines, Barlow and Barlow Condensed).

## Goals

1. **A verdict at the top of every card**, worked out from data the card already has: Trending up, Cooling off or Steady, with a count of the stats behind it.
2. **Hover shows a compact portrait card** (name plate, verdict, radar). **Pinning expands it into a landscape card** that adds a "Biggest moves" table, with a smooth "glide" transition.
3. **All three windows stay visible on every stat**: Season, L10 and L5 values stacked under each axis label, as today.
4. **New colours for the three windows** that are easy to tell apart.
5. The Sage slab look, in place of today's flat navy panel.

## Non-goals

- No new data, no new nba.com requests, no new message types. Everything comes from the existing `SpiderData` (`src/shared/spider.ts`).
- No change to the table overlay, filter bar, shading or the wrong-tab banner.
- No dark mode for the card.
- No settings for the verdict thresholds.
- The share card (paused, `docs/superpowers/specs/2026-10-31-share-card-design.md`) is not changed here. It may adopt this look later through its own spec.

## Anti-goals (failure even if it works)

- The card runs off the screen, or covers the player row so badly that it gets in the way.
- The verdict overstates things: calling a player "Trending up" on a thin or mixed sample, or hiding that a window is missing.
- The transition feels slow or janky when scanning many players, or ignores the device's reduce-motion setting.
- Text that is hard to read (small numbers in pale colours on the light card).
- Any of today's card features disappear: hover delay, click to pin, ESC / X / click-outside to dismiss, axis detail strip, last-played line, loading / no mapping / failed states, dimmed legend for a missing window, live update on Window and Per Mode changes.

## Approaches considered

During the mockup rounds:

1. **Graded slab** (hhsckl): trading-card case, team-colour picture window, verdict on the slab label. Fun, but the team colour clashes with the green/red verdict.
2. **Scout sheet** (fNBA2K Sage): light paper, verdict banner, ranked moves table. Most readable.
3. **Night board** (4dvault): dark, glowing gold numbers. Loudest, but off-brand next to Yahoo.

**Chosen: the scout sheet's colours and table inside the graded slab's case** (B inside A). Then, for layout: portrait only (too tall with the table), landscape only (too wide for a hover preview), or **portrait on hover that expands to landscape on pin (chosen)**. For the transition, a 3D card flip was mocked up against the **glide (chosen)**, because the glide shows where each piece goes.

## Design

### Structure

Outside in:

- **Slab**: the case. Rounded 16px, sage-grey gradient `linear-gradient(160deg, #eef1eb, #c9d0c6 55%, #e3e7e0)`, soft shadow, 10px padding.
- **Name plate** (top of the slab, both states): dark `#2c3631`, rounded 8px. Small caps line `TEAM · POS · PER MODE` (for example `Atlanta · F · Per Game`) in `#a9b4ad`, then the player name in Barlow Condensed 800, about 27px, `#edf0ea`. The close X sits at the plate's top right, pinned state only. The existing **last-played line** (`Last played Oct 12 (3 weeks ago)`) goes under the name in the plate, in a warm amber readable on the dark plate.
- **Card**: inside the slab, 4px court blue `#3b6ea8` border, rounded 10px, paper `#f6f8f3`.
  - **Verdict banner** (see Verdict).
  - **Radar window**: light radial `#fbfcf9` to `#edf0ea`, the radar, then the legend.
  - **Moves table** (pinned only).
  - **Footnote** (pinned only): "Bar and number: change in league percentile. TO counts as better when lower."

### Hover preview (portrait)

About 352px wide. Top to bottom: name plate, verdict banner (full width), radar window with legend, and a hint line "Click the name to pin and see the biggest moves". No table, no X, no axis strip (the axis strip is pinned-only today too).

### Pinned (landscape)

About 660px wide. Name plate across the top. Below it, the card is two columns:

- Left (324px): the radar window and legend.
- Right: the verdict banner at the head of the column, then the moves table, then the footnote.

The **axis detail strip** (rank, league average, player, percentile; today's behaviour) appears at the bottom of the right column in place of the footnote while an axis is selected, and the footnote returns when it is closed. (Builder's call below on exact spacing.)

### Verdict

Computed per card from `windows.season.percentiles` and `windows.L5.percentiles`, over the nine radar axes, using the pre-inverted TOV percentile (so a lower TO counts as better).

- For each axis, `d = L5 percentile - Season percentile`.
- **Up** if `d >= 5`, **down** if `d <= -5`, otherwise **about the same**.
- **Trending up** when `ups - downs >= 3`. **Cooling off** when `downs - ups >= 3`. **Steady** otherwise.

| Verdict | Grade box | Headline | Sub line | Banner | Box | Headline colour |
|---|---|---|---|---|---|---|
| Trending up | `▲ 6/9` (ups) | TRENDING UP | `Last 5 up on 6 of 9 stats, down on 3` | `#dcefe0` | `#2f7d46` | `#1f5a33` |
| Cooling off | `▼ 7/9` (downs) | COOLING OFF | `Last 5 down on 7 of 9 stats, up on 0` | `#f6dedb` | `#b8473d` | `#8a2f27` |
| Steady | `= 9/9` (about the same) | STEADY | `Last 5 about the same as his season on 9 of 9`, or when mixed `Mixed: up on 4, down on 2, 3 about the same` | `#e6e9e4` | `#66716b` | `#3f4a45` |
| Still out | none | OUT SINCE OCT 12 | `His last 5 are from before then` | `#e6e9e4` | none | `#3f4a45` |

The grade box also carries a small `L5` label under the count. The Steady sub line uses the plain "about the same on N of 9" form only when there are no ups and no downs; otherwise it uses the Mixed form (builder's-check call, so the sub line never hides a mixed sample).

**Still out (owner decisions, 2026-12-05).** When `SpiderData.lastPlayed.old` is true (the existing rule behind the "Last played" line: last game more than 14 days ago, or his team has played 8 or more games since), he is still out, so there is no verdict. The banner is grey and reads `OUT SINCE <date of last game>` (same date format as the last-played line, for example `OUT SINCE OCT 12`) with `His last 5 are from before then`. The radar, arrows and moves table stay as they are. This check comes before the verdict rule. (First shipped in v0.2.8 as "Back from absence"; renamed in v0.2.10 because the player has not come back.)

**No minimum-games rule** (owner decision): a player with few games naturally lands on Steady because his L5 is most of his season, and adding one would need games played in `SpiderData`, which this redesign does not add. An axis missing a percentile in either window is left out, and the counts are over the axes that remain (for example `▲ 5/8`).

**No verdict** when the Season or L5 window is missing (`null`): the banner shows a grey "Not enough games yet" with no count, and the moves table compares L10 with Season if L10 exists, otherwise it is hidden and the pinned card stays portrait.

The verdict follows the current Per Mode, like the rest of the card (counting-stat percentiles can differ between Per Game and Per 36).

### Radar

Same nine axes, order and percentile scale as today. Changes:

- **Window colours (owner's pick, option B)**:

| Window | Line | Fill | Text (stacked values) | Line style |
|---|---|---|---|---|
| Season | `#9aa69f` | `rgba(150,165,155,.14)` | `#7d8982` | dashed `4 3`, 1.5px |
| L10 | `#e0a030` | `rgba(224,160,48,.16)` | `#9a6408` | solid, 1.6px |
| L5 | `#2f63a3` | `rgba(47,99,163,.26)` | `#1f4f8a` | solid, 2.4px, dots at each point |

  Green and red are kept out of the window colours because they mean better and worse on the arrows and bars.
- **Grid**: rings at 25 / 50 / 75 / 100 in `#d2d9ce`, the 50 ring dashed.
- **Axis labels**: stat label in `#2c3631` bold, plus a green `▲` (`#2f7d46`) or red `▼` (`#b8473d`) when `|d| >= 8`. Under it, Season, L10 and L5 values stacked in the text colours above, L5 bold. The TO axis keeps today's `TO↓` label.
- **Legend**: a dashed outline box for Season, solid swatches for L10 and L5. A missing window is dimmed in the legend and its polygon omitted, as today.

### Moves table

- Header: `BIGGEST MOVES | SZN | L10 | L5 | L5 VS SZN` (small caps, `#66716b`). The last header is centred over the bars.
- Rows: the **6 axes with the largest `|d|`**, largest first. Shown for every verdict, including Steady (owner decision: keep the table so every card behaves the same).
- Columns: stat label (bold), Season value (`#66716b`), L10 value (`#9a6408`), L5 value (`#1f4f8a`, bold), and a change bar.
- **Change bar**: 104px wide, centred in its cell, with a 1px centre line `#b8c2b3`. Positive moves grow right in `#4f9a63` with the number (`+22`) at the right end in `#2f7d46`; negative moves grow left in `#c45a4f` with the number (`-17`) at the left end in `#b8473d`. Bar length is `min(26px, |d| x 1.1)` per side.
- A missing L10 value shows `-`.

### Transition: glide

Pin (about 560ms total for the shape change):

1. The slab animates its width and height from portrait to landscape with a slight spring overshoot (`cubic-bezier(.22,1.18,.36,1)`).
2. In the same motion, the verdict banner slides from its portrait spot to the head of the right column, and the radar window rises into its landscape spot (measure before and after, then animate the difference: the FLIP technique).
3. A light sheen sweeps across the slab once (starts about 120ms in, 900ms long).
4. The grade box pops (scale 1 to 1.14 to 1, about 420ms, starting about 260ms in).
5. The table rows drop in one by one (fade and 6px slide, 260ms each, 55ms apart, starting about 300ms in). Each bar grows from the centre line (about 420ms, springy) and its number counts up from 0 (about 450ms, ease-out). The footnote fades in last.

Closing (X, ESC, click outside, or pinning another player) removes the card completely, as today (owner decision, 2026-12-05). It fades out in about 150ms; there is no reverse glide and no return to the hover preview. Hovering a name again shows a fresh portrait preview.

With the device's **reduce motion** setting on, the card switches instantly with no animation.

Switching Window or Per Mode while pinned re-renders in place and replays only step 5 (rows, bars, counts).

### Placement

- Hover preview: as today, below the player name, left-aligned with it.
- Pinned: the card widens toward the side with room. If the right side cannot fit 660px within the viewport, it grows to the left instead. If neither side fits, it stays portrait and the table sits under the radar inside the same card.

### Type

Barlow (400, 500, 600, 700) for text and Barlow Condensed (700, 800) for the name, the verdict headline and the grade count. See Open decision for how the fonts get there.

## Constraints

- The card is built in a shadow root on Yahoo's page (`createSpiderTooltipController`). Chrome ignores `@font-face` declared inside a shadow root, so any bundled font must be declared in the page's document (or an equivalent that works in content scripts), served through `web_accessible_resources`.
- Plain DOM and SVG only: no custom elements, no chart or animation libraries (project rules). The Web Animations API is fine.
- Existing behaviour listed under Anti-goals must keep working, and the existing tests for the tooltip and chart need updating, not deleting.
- No em or en dashes in user-facing strings.

## Fonts (owner decision, 2026-12-05)

Bundle **Barlow** (400, 500, 600, 700) and **Barlow Condensed** (700, 800) as woff2 (SIL Open Font License, the same fonts as fNBA2K and hhsckl), about 4 to 6 files and 100 to 150 KB. The owner has approved downloading them; ship the licence file with them. Because Chrome ignores `@font-face` inside a shadow root, declare the faces in Yahoo's document (once per page) with URLs from `chrome.runtime.getURL`, and list the files under `web_accessible_resources` for the Yahoo match patterns. Fallback stacks: `'Barlow Condensed', 'Arial Narrow', sans-serif` and `Barlow, system-ui, sans-serif`.

## Left to the builder

- Exact pixel spacing, shadow values and the sheen gradient, within the mockup's look.
- How the transition is coded (Web Animations API or CSS), as long as it matches the steps above and respects reduce motion.
- Where the verdict logic lives (a small pure module with its own unit tests is expected, per the project's TDD rule).
- How the axis detail strip fits in the right column.
- Whether the hover hint line is shown on every hover or only until the user has pinned once.
- Vertical placement (for example opening above the name near the bottom of the window), clicking a name before the preview has loaded, and the headers when the table falls back to L10 vs Season.
