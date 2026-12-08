# Share card - design (revised)

Date: 2026-12-08
Status: approved 2026-12-08, amended 2026-12-08 (Save dropped, see below)

> **Amendment (2026-12-08, owner's decision):** Save is dropped; the menu has `Copy wide` and `Copy tall` only, and a failed copy says `Copy failed`. In testing on Yahoo, the download was silently blocked: Yahoo serves its pages with a CSP sandbox without `allow-downloads` (console: "Download is disallowed. The frame initiating or instantiating the download is sandboxed"). Alternatives were the `downloads` permission or a HoopRadar tab that saves and closes; the owner chose copy only. Anyone who wants a file can paste the image somewhere and save it. Text below that mentions Save, the filename or `Saved` is superseded by this note.
Supersedes: `2026-10-31-share-card-design.md` (written before the v0.2.8 radar card redesign)

## Intent

GMs argue about players: pick him up, drop him, he's heating up, he's cooling off. HoopRadar's pinned radar card already makes that case (verdict, radar, biggest moves), but only inside the user's own browser.

The share card turns the pinned card into an image a GM can paste into X, Discord or a league chat. The image is the card itself, exactly as it looks in Yahoo, so people who have seen HoopRadar recognise it and people who haven't see the real product. Every image carries `hoopradar.app`, so sharing doubles as word of mouth.

The owner rejected a re-laid-out 16:9 version (option B, 2026-12-08) as "too big and too far off the pop up version". Fidelity to the live card is the point.

## Goals

- A share icon on the **pinned** card's name plate opens a four-item menu: **Copy wide**, **Copy tall**, **Save wide**, **Save tall** (owner's pick, matching divac's Tall / Wide save menu).
- **Wide** is the pinned card's landscape layout; **Tall** is its portrait layout (verdict, radar, biggest moves, footnote stacked). Both at the card's real size, rendered at 2x for sharpness (in the spike: Wide 1320x960 pixels, Tall about 704x1500).
- Under the card, inside the slab, a slim brand strip: the HoopRadar logo and `hoopradar.app` on the left; on the right `2026-27 · Per Game · As of Dec 8` over `Data: nba.com. Not affiliated with Yahoo or the NBA`. In Tall the two parts stack, left-aligned.
- Copy puts a PNG on the clipboard; Save downloads it.

## Non-goals

- Two-player comparison card.
- A direct "post to X" button.
- Other sizes (square, story, a 16:9 frame). The image is the card's own shape.
- Share on the hover preview, the stats table or anywhere else.

## Anti-goals (failure even if it technically works)

- An image that looks different from the live card (re-laid-out, rescaled, restyled).
- Any Yahoo league data on the image: league, team or manager names. Cards are posted publicly. (The player's team and Yahoo position on the name plate are player info, not league info.)
- NBA headshots, team logos, Yahoo or NBA branding, or anything implying affiliation.
- A strip that misstates the data: wrong Per mode, or an as-of date newer than the data.
- New nba.com requests, new runtime dependencies, or new manifest permissions beyond `web_accessible_resources` entries.

## Approaches

- **A. Redraw the card on a canvas by hand** (divac and the October plan). Full control, but a second copy of the card's layout (500+ lines) that drifts from the live card with every change.
- **B. Snapshot the card's own DOM** (picked by the owner, 2026-12-08). Clone the pinned card's markup and styles into an SVG `foreignObject`, draw it on a canvas, export PNG. Always matches the card because it is the card; Tall reuses the existing portrait layout. About 80 lines, no new libraries.
- **C. Rebuild the card as one SVG drawing.** Safer rendering than B, but again a second copy of the layout.

**Spike result (2026-12-08), B is viable:**
- In Edge, the mockup card (both layouts) snapshotted correctly at 2x with Barlow fonts and the logo embedded as data URLs; `canvas.toBlob` was not blocked (no tainting). Wide PNG about 700 KB.
- One fidelity gap: in the Tall snapshot the radar sat left of centre, though the live card centred it (a type selector like `.window svg` did not apply inside the `foreignObject`). Expect a few such gaps; the build must compare snapshot against live card in both layouts.
- On Yahoo, the owner ran a console snippet: `navigator.clipboard.write` with an `image/png` `ClipboardItem` worked from a click, and the image pasted fine. Yahoo's page policy allows clipboard writes.

## Behaviour

### The share icon and menu

- Sits in the name plate, just left of the close button, on the pinned card only. Absent on the hover preview, on "no mapping" and "Stats unavailable" cards, and until the card's data has rendered. *(my call)*
- Clicking it opens a small menu inside the card's shadow root with the four items. Escape or a click outside the menu closes it, without unpinning the card. *(my call)*
- After an action the menu closes and the icon area briefly shows `Copied` or `Saved`; a failure shows `Copy failed, try Save` (Save still works). *(my call)*

### What the image shows

- The pinned card as rendered, in the requested layout, with these differences only:
  - No close button and no share icon.
  - The footnote reads `Bar and number: change in league percentile. TO counts as better when lower.` (drops "Click an axis for its rank", since an image cannot be clicked). If the user has an axis open, the image shows this footnote, not the axis detail. *(my call)*
  - The brand strip is added under the card.
  - No animation state: bars, rows and count-ups at their final values, regardless of whether the glide has finished.
- Everything else as on the live card, including the verdict, arrows, the last-played line and the stale-data line (`Couldn't update. Showing data from <date>`), because both are true and keep a public claim honest. *(my call)*
- A layout the live card is not currently in (Wide while the card is portrait because there was no room, or Tall while it is landscape) is rendered off-screen in that layout; the user never sees the card change shape. *(my call)*

### The strip's facts must be true

- Season: the current season string (`2026-27`), from the same helper the page uses.
- Per mode: the Per mode of the data drawn (`Per Game` or `Per 36`), from `SpiderData.perMode`.
- As of: `staleSince` when the card shows saved data, otherwise the date the card's data loaded. Never the date of sharing if that is later than the data. *(my call: `SpiderData` has no nba.com fetch time; the load date is at most one day off for data cached before midnight, same trade-off the October plan accepted.)*

### Output

- **Copy:** writes the PNG to the clipboard. The snapshot is asynchronous; pass a `Promise<Blob>` to `ClipboardItem` so the click's user activation is not lost while the image renders. *(my call, verify in Chrome)*
- **Save:** downloads `hoopradar-<player-slug>-<yyyy-mm-dd>-<wide|tall>.png`, for example `hoopradar-leaky-black-2026-12-08-tall.png`. The date is the as-of date. The slug strips accents and punctuation (`Nikola Jokić` to `nikola-jokic`, `D'Angelo Russell` to `dangelo-russell`). *(my call)*

## Constraints

- Follow `CLAUDE.md`: TDD for logic modules, strict TypeScript, `.js` imports, small single-purpose files, plain DOM plus shadow DOM, no custom elements.
- The snapshot reuses the card's real styles (the `STYLES` string in `src/ui/spider-tooltip.ts`) and real markup, not a copy.
- Fonts: the snapshot must embed the Barlow faces as data URLs (an SVG image cannot load `chrome-extension://` fonts). Fetch the woff2 files already in `public/fonts` (already web-accessible) with `chrome.runtime.getURL`, once per page.
- Logo: `site/favicon.svg` is not in the extension. Inline it as a string or add a copy under `public/` (and to `web_accessible_resources` if fetched). Builder's choice; note any manifest change.
- No em or en dashes in files, commits or docs. Commit as `ccc1236 <145925203+ccc1236@users.noreply.github.com>`.

## Testing

- Unit (jsdom): filename and slug, strip text (season, Per mode, as-of including the stale case), preparing the clone (close and share removed, footnote text, layout class set, animations neutralised), menu wiring (shown only on a pinned card with data, closes on Escape, calls copy or save with the right layout, failure message) with the snapshot and clipboard mocked.
- jsdom cannot render `foreignObject` or canvases, so the rendered image is verified by hand: add steps to `docs/SMOKE.md` comparing each image against the live card for a Trending up, a Cooling off, a still-out, and a stale-data player, in both layouts.

## Left to the builder

- Module layout (for example a pure `shareStrip`/`shareFilename` module, a `snapshot` module, and the menu inside the tooltip).
- How to neutralise animations in the clone and fix fidelity gaps like the radar centring.
- How the share icon looks (a small icon in the plate's colour, matching the close button).
- The exact logo embedding.

## Calls made in this doc (for the owner to check)

1. Share icon only on a pinned card with data.
2. Menu closes on Escape or outside click without unpinning the card.
3. `Copied` / `Saved` / `Copy failed, try Save` feedback.
4. Footnote replaces any open axis detail in the image.
5. Last-played and stale-data lines stay on the image.
6. The other layout renders off-screen.
7. As-of date is the data's date (`staleSince` or load date).
8. `ClipboardItem` gets a promise to keep the click's activation.
9. Filename pattern with `-wide` / `-tall`.
