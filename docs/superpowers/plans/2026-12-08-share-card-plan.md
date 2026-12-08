# Share Card Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A share icon on the pinned radar card that copies or saves a PNG of the card itself, in its wide (landscape) or tall (portrait) layout, with a `hoopradar.app` strip.

**Architecture:** Pure helpers build the strip text and filename. A clone of the pinned card's shadow-DOM `.slab` is prepared for sharing (controls removed, table re-rendered at final values, layout class set, brand strip added), measured off-screen, serialised into an SVG `foreignObject` with the Barlow fonts and logo embedded as data URLs, drawn on a 2x canvas and exported as PNG. The tooltip gets the icon and a four-item menu that calls copy or save.

**Tech Stack:** TypeScript strict, Vitest + jsdom, Canvas 2D, SVG `foreignObject`, `navigator.clipboard.write` + `ClipboardItem`, `chrome.runtime.getURL`.

**Spec:** `docs/superpowers/specs/2026-12-08-share-card-design.md`

> **Amendment (2026-12-08):** Save was dropped after Task 4 (Yahoo's sandbox blocks downloads; see the spec's amendment). `savePng`, `shareFilename` and the Save menu items were removed; the menu is `Copy wide`, `Copy tall`, and a failed copy says `Copy failed`.

## Global Constraints

- Menu items, in order: `Copy wide`, `Copy tall`, `Save wide`, `Save tall`.
- Feedback text: `Copied`, `Saved`, `Copy failed, try Save`.
- Image footnote exactly: `Bar and number: change in league percentile. TO counts as better when lower.`
- Strip right side: `<season> · <Per Game|Per 36> · As of <Mon D>` over `Data: nba.com. Not affiliated with Yahoo or the NBA`; left side the logo and `hoopradar.app`.
- Filename `hoopradar-<player-slug>-<yyyy-mm-dd>-<wide|tall>.png`; the date is the as-of date.
- As of = `SpiderData.staleSince` when set, else the time the card's data rendered.
- Render scale 2. The image must look like the live card: reuse the tooltip's `STYLES`, never a copy.
- No new runtime dependencies, no new manifest permissions, no nba.com requests. Logo is inlined (no manifest change).
- No em or en dashes in files, commits or docs. Commit as `ccc1236 <145925203+ccc1236@users.noreply.github.com>`.
- Before each commit: `npm run typecheck`, `npm test`, `npm run build`, all green.

**Plan decisions (builder calls the spec left open):**
- When the pinned card has nothing to compare (no moves table, it stays portrait), the menu offers only `Copy tall` and `Save tall`.
- The share icon is a `<button data-role="share">` in the plate, left of the close button; the menu is `<div data-role="share-menu">` with `<button data-action="copy-wide|copy-tall|save-wide|save-tall">`; feedback is `<span data-role="share-status">` shown in place of the icon for 1800 ms.
- `site/favicon.svg` is copied verbatim into `src/ui/share-logo.ts` as a string; a test keeps the two identical.

## Review Focus

1. Sharing while the glide or count-up is still running: the image shows final numbers, not a half-counted `+7` (Task 2 test: the clone's table is re-rendered from data).
2. Escape with the menu open closes only the menu; the card stays pinned. A second Escape unpins (Task 4 test).
3. A pinned card whose refetch fails after a Per mode change ("Stats unavailable"): the share icon disappears (Task 4 test).
4. Clipboard write rejected: status `Copy failed, try Save`, and Save still works afterwards (Task 4 test).
5. Names with accents and punctuation (`Nikola Jokić`, `D'Angelo Russell`, `Jaren Jackson Jr.`) give clean slugs (Task 1 test).

---

### Task 1: Share text and logo

**Files:**
- Create: `src/shared/shareText.ts`, `src/ui/share-logo.ts`
- Test: `test/unit/shareText.test.ts`, `test/unit/share-logo.test.ts`

**Interfaces:**
- Produces:
  - `export type ShareLayout = "wide" | "tall";`
  - `export function shareAsOf(data: SpiderData, renderedAt: number): number` (`data.staleSince ?? renderedAt`)
  - `export function shareStripText(perMode: PerModeKey, asOf: number, now?: Date): { facts: string; legal: string }` (season from `currentSeason(now)` in `src/background/season.ts`)
  - `export function shareFilename(name: string, asOf: number, layout: ShareLayout): string`
  - `export const SHARE_FOOTNOTE: string` (exact text from Global Constraints)
  - `src/ui/share-logo.ts`: `export const LOGO_SVG: string` and `export function logoDataUrl(): string` (`data:image/svg+xml;charset=utf-8,` + `encodeURIComponent(LOGO_SVG)`)

- [ ] **Step 1: Write the failing tests**

```ts
// test/unit/shareText.test.ts
const dec8 = new Date(2026, 11, 8, 15, 0).getTime();
it("strip facts name the season, Per mode and as-of date", () => {
  expect(shareStripText("PerGame", dec8, new Date(2026, 11, 8))).toEqual({
    facts: "2026-27 · Per Game · As of Dec 8",
    legal: "Data: nba.com. Not affiliated with Yahoo or the NBA",
  });
  expect(shareStripText("Per36", dec8, new Date(2026, 11, 8)).facts).toBe("2026-27 · Per 36 · As of Dec 8");
});
it("as of is the saved-data date when the card shows saved data", () => {
  const nov3 = new Date(2026, 10, 3).getTime();
  expect(shareAsOf({ ...data, staleSince: nov3 }, dec8)).toBe(nov3);
  expect(shareAsOf(data, dec8)).toBe(dec8);
});
it("filenames slug the name and carry the as-of date and layout", () => {
  expect(shareFilename("Leaky Black", dec8, "tall")).toBe("hoopradar-leaky-black-2026-12-08-tall.png");
  expect(shareFilename("Nikola Jokić", dec8, "wide")).toBe("hoopradar-nikola-jokic-2026-12-08-wide.png");
  expect(shareFilename("D'Angelo Russell", dec8, "wide")).toBe("hoopradar-dangelo-russell-2026-12-08-wide.png");
  expect(shareFilename("Jaren Jackson Jr.", dec8, "tall")).toBe("hoopradar-jaren-jackson-jr-2026-12-08-tall.png");
});
// test/unit/share-logo.test.ts
it("the inlined logo matches site/favicon.svg", () => {
  expect(LOGO_SVG).toBe(readFileSync(resolve(__dirname, "../../site/favicon.svg"), "utf8"));
  expect(logoDataUrl().startsWith("data:image/svg+xml;charset=utf-8,%3Csvg")).toBe(true);
});
```

(`data` is a minimal `SpiderData` built in the test file.)

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run test/unit/shareText.test.ts test/unit/share-logo.test.ts`
Expected: FAIL, modules not found.

- [ ] **Step 3: Implement the two modules**

Slug: drop apostrophes first, then NFD and strip `\p{M}`, lowercase, runs of non `[a-z0-9]` to `-`, trim dashes. Dates use local time; `As of` uses `toLocaleDateString("en-US", { month: "short", day: "numeric" })`.

- [ ] **Step 4: Run them to verify they pass**

Run: `npx vitest run test/unit/shareText.test.ts test/unit/share-logo.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit** `feat(share): strip text, filename and inlined logo`

---

### Task 2: Prepare the card clone

**Files:**
- Create: `src/ui/share-clone.ts`
- Modify: `src/ui/spider-tooltip.ts` (export `STYLES` as `RADAR_STYLES`, no other change)
- Test: `test/unit/share-clone.test.ts`

**Interfaces:**
- Consumes: Task 1 (`ShareLayout`, `SHARE_FOOTNOTE`, `logoDataUrl`), `renderMovesTable(data)` from `src/ui/moves-table.ts`.
- Produces:
  - `export const SHARE_STYLES: string` (brand strip styles for both layouts, plus `.window svg { display: block; margin: 0 auto; }` scoped by class so it applies inside `foreignObject`; the spike showed type-only selectors there can fail)
  - `export function prepareShareClone(slab: HTMLElement, data: SpiderData, layout: ShareLayout, strip: { facts: string; legal: string }): HTMLElement`

- [ ] **Step 1: Write the failing tests** (build a pinned slab by pinning a card through `createSpiderTooltipController` as `spider-tooltip.test.ts` does, then read `.slab` from its shadow root)

```ts
it("removes the close button and the share controls", () => {
  const c = prepareShareClone(slab, trendingUpData, "wide", strip);
  for (const role of ["close", "share", "share-menu", "share-status"]) expect(c.querySelector(`[data-role="${role}"]`)).toBeNull();
});
it("sets the requested layout class", () => {
  expect(prepareShareClone(slab, trendingUpData, "tall", strip).classList.contains("portrait")).toBe(true);
  const w = prepareShareClone(slab, trendingUpData, "wide", strip);
  expect(w.classList.contains("landscape")).toBe(true);
  expect(w.classList.contains("portrait")).toBe(false);
});
it("shows the image footnote, never the axis detail", () => {
  const c = prepareShareClone(slabWithAxisOpen, trendingUpData, "wide", strip);
  expect(c.querySelector(".footnote")!.textContent).toBe(SHARE_FOOTNOTE);
  expect(c.querySelector('[data-role="foot"]')!.classList.contains("axis")).toBe(false);
  expect(c.querySelector('[data-role="strip"]')).toBeNull();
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
});
```

(`trendingUpData`: copy the fixture from `spider-tooltip.test.ts`; its biggest move is TO at +22.)

- [ ] **Step 2: Run to verify failure** `npx vitest run test/unit/share-clone.test.ts`, expected FAIL, module not found.

- [ ] **Step 3: Implement `prepareShareClone`** as a deep clone; remove the listed roles and the `.close` button; replace the table wrap's children with `renderMovesTable(data)`; footnote text and drop `strip`/`axis`; set `pinned` plus `landscape` or `portrait`; append the brand strip `<div data-role="brand">`.

- [ ] **Step 4: Run to verify pass**, then the whole suite (`npm test`) since `spider-tooltip.ts` changed.

- [ ] **Step 5: Commit** `feat(share): prepare a static clone of the pinned card`

---

### Task 3: Render to PNG, copy and save

**Files:**
- Create: `src/ui/share-render.ts`, `src/ui/share-actions.ts`
- Modify: `src/ui/radar-fonts.ts` (export `FACES` as `RADAR_FACES`, no other change)
- Test: `test/unit/share-render.test.ts`, `test/unit/share-actions.test.ts`

**Interfaces:**
- Consumes: Task 2 (`RADAR_STYLES`, `SHARE_STYLES`), `RADAR_FACES` from `src/ui/radar-fonts.ts`.
- Produces:
  - `export function embeddedFontCss(fetchImpl?: typeof fetch): Promise<string>`: `@font-face` rules for every `RADAR_FACES` entry with `src: url(data:font/woff2;base64,...)`, fetched from `chrome.runtime.getURL("public/fonts/<file>")`, cached in a module promise (one fetch per file per page).
  - `export function renderSharePng(clone: HTMLElement, scale?: number): Promise<Blob>`: mounts the clone in a temporary shadow host at `position:fixed; left:-10000px; top:0` with `RADAR_STYLES + SHARE_STYLES`, measures `offsetWidth`/`offsetHeight`, removes the host, serialises the clone into `<svg><foreignObject><div xmlns="http://www.w3.org/1999/xhtml"><style>fonts + RADAR_STYLES + SHARE_STYLES</style>...`, decodes it as an image, draws it on a canvas `scale` times larger (default 2), resolves `toBlob("image/png")`, rejects if the blob is null.
  - `export function copyPng(blob: Promise<Blob>): Promise<void>`: `navigator.clipboard.write([new ClipboardItem({ "image/png": blob })])`. Pass the promise, not an awaited blob, so the click's user activation survives the render.
  - `export function savePng(blob: Blob, filename: string): void`: object URL, `<a download>` click, revoke after 10 s.

- [ ] **Step 1: Write the failing tests** (jsdom cannot render, so test the edges)

```ts
it("embeds every radar face as a woff2 data URL and fetches each file once", async () => {
  const fetchImpl = vi.fn(async () => new Response(new Uint8Array([1, 2, 3])));
  const css = await embeddedFontCss(fetchImpl);
  expect(css.match(/@font-face/g)!.length).toBe(RADAR_FACES.length);
  expect(css).toContain("url(data:font/woff2;base64,AQID)");
  await embeddedFontCss(fetchImpl);
  expect(fetchImpl).toHaveBeenCalledTimes(RADAR_FACES.length);
});
it("copyPng hands the clipboard a promise so activation is kept", async () => {
  const write = vi.fn(async () => {});
  const items: unknown[] = [];
  vi.stubGlobal("ClipboardItem", class { constructor(d: Record<string, unknown>) { items.push(d); } });
  vi.stubGlobal("navigator", { clipboard: { write } });
  const p = Promise.resolve(new Blob());
  await copyPng(p);
  expect((items[0] as Record<string, unknown>)["image/png"]).toBe(p);
});
it("savePng clicks a download link with the filename", () => {
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  URL.createObjectURL = vi.fn(() => "blob:x"); URL.revokeObjectURL = vi.fn();
  savePng(new Blob(), "hoopradar-a-2026-12-08-wide.png");
  expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe("hoopradar-a-2026-12-08-wide.png");
});
```

(Stub `chrome.runtime.getURL` with `vi.stubGlobal("chrome", ...)`; reset the font cache between tests with an exported `resetFontCacheForTests()`.)

- [ ] **Step 2: Run to verify failure**, expected FAIL, modules not found.

- [ ] **Step 3: Implement both modules.** `renderSharePng` has no unit test (jsdom cannot decode SVG images); it is verified in Task 4's smoke steps.

- [ ] **Step 4: Run to verify pass**, then `npm run typecheck`.

- [ ] **Step 5: Commit** `feat(share): render the clone to PNG, copy and save`

---

### Task 4: Share icon and menu on the pinned card, docs

**Files:**
- Modify: `src/ui/spider-tooltip.ts`, `docs/SMOKE.md`, `CLAUDE.md`, `README.md`
- Test: `test/unit/spider-tooltip.test.ts`

**Interfaces:**
- Consumes: Tasks 1 to 3.
- Produces: optional `SpiderTooltipDeps.share?: { render(clone: HTMLElement): Promise<Blob>; copy(blob: Promise<Blob>): Promise<void>; save(blob: Blob, filename: string): void }`, defaulting to `renderSharePng`, `copyPng`, `savePng`. Tests inject fakes.

- [ ] **Step 1: Write the failing tests** (in `spider-tooltip.test.ts`, with a `share` fake: `render` resolves a `Blob`, `copy` and `save` are `vi.fn`; add a `pinWith(data)` helper next to `openWith` that resolves `send` with the data and clicks the anchor)

```ts
it("no share icon on a hover preview", async () => {
  const root = await openWith(trendingUpData);
  expect(root.querySelector('[data-role="share"]')).toBeNull();
});
it("a pinned card with data has a share icon whose menu lists four actions", async () => {
  const root = await pinWith(trendingUpData);
  (root.querySelector('[data-role="share"]') as HTMLElement).click();
  expect([...root.querySelectorAll('[data-role="share-menu"] button')].map((b) => b.textContent))
    .toEqual(["Copy wide", "Copy tall", "Save wide", "Save tall"]);
});
it("a card with nothing to compare offers only the tall actions", async () => { /* data with season null */ });
it("Save tall saves a portrait clone under the right filename and says Saved", async () => {
  // click share, click [data-action="save-tall"], flush promises
  expect(share.render.mock.calls[0]![0].classList.contains("portrait")).toBe(true);
  expect(share.save).toHaveBeenCalledWith(expect.any(Blob), expect.stringMatching(/^hoopradar-jalen-johnson-\d{4}-\d{2}-\d{2}-tall\.png$/));
  expect(root.querySelector('[data-role="share-status"]')!.textContent).toBe("Saved");
});
it("Copy wide copies and says Copied", async () => { /* expect share.copy called once, status "Copied" */ });
it("a rejected copy says Copy failed, try Save, and Save still works", async () => { /* copy rejects; then save-wide works */ });
it("Escape closes the menu first and keeps the card pinned", async () => {
  // open menu, keydown Escape on document: menu gone, card still there; second Escape: card gone
});
it("a click outside the menu but inside the card closes the menu without unpinning", async () => {});
it("the share icon goes when a refetch fails", async () => {
  // pin, then send rejects, controller.onPerModeChange(): no [data-role="share"]
});
```

- [ ] **Step 2: Run to verify failure** `npx vitest run test/unit/spider-tooltip.test.ts`, expected the new tests FAIL.

- [ ] **Step 3: Implement in `spider-tooltip.ts`**
  - Record `renderedAt = Date.now()` in `renderReady`; add the share icon there when the card is pinned (and in `applyPinned` when data is already present); remove it in `renderMessage` and `dismiss`.
  - Menu items from whether `renderMovesTable(currentData)` is non-null (Plan decisions).
  - Action: `prepareShareClone(slab, currentData, layout, shareStripText(currentData.perMode, shareAsOf(currentData, renderedAt)))`, then `render`, then `copy(blobPromise)` or `save(blob, shareFilename(currentData.name, asOf, layout))`, then the status text for 1800 ms.
  - `onKeyDown`: when the menu is open, close it and return before the dismiss logic.
  - Icon styling in `STYLES`: a small button in the plate's muted colour, matching `.close`, placed left of it.

- [ ] **Step 4: Run to verify pass**, then the full chain: `npm run typecheck`, `npm test`, `npm run build`.

- [ ] **Step 5: Docs**
  - `docs/SMOKE.md`: new section "Share card". For a Trending up, a Cooling off, a still-out and a stale-data player: use each of the four actions; the pasted or saved image matches the live card in that layout (fonts are Barlow, radar centred, final numbers, brand strip facts true), no close button or share icon in the image; Copy right after pinning (during the glide) still pastes the finished card; Escape with the menu open keeps the card pinned.
  - `CLAUDE.md` gotcha: the share image is a snapshot of the card's own DOM in an SVG `foreignObject`; fonts and images must be embedded as data URLs, and type-only selectors may not apply there, so share-specific fixes go in `SHARE_STYLES` with class selectors.
  - `README.md`: one bullet under features for copying or saving the card as an image.

- [ ] **Step 6: Commit** `feat(share): copy or save the pinned radar card as an image`
