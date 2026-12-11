# CLAUDE.md

Project conventions and technical context for AI coding agents working in this repo. Read this before making changes.

## What this is

HoopRadar is a Chromium MV3 extension that overlays advanced metrics (eFG%, TS%, USG%) from nba.com/stats onto Yahoo Fantasy Basketball pages, plus adds game-based time windows (Last 5, Last 10) and a Per 36 mode that Yahoo does not natively support.

Tech stack: TypeScript (strict + `noUncheckedIndexedAccess`), Vite, `@crxjs/vite-plugin`, plain DOM plus shadow DOM for UI (no React, no chart libs, no custom elements), Vitest with `fake-indexeddb` for tests, GitHub Actions for CI.

## Workflow

For any non-trivial change, follow the superpowers skill chain. Do not skip stages.

1. **brainstorming** to turn an idea into an approved design spec. Spec lives at `docs/superpowers/specs/YYYY-MM-DD-<topic>-design.md`.
2. **writing-plans** to break the spec into TDD tasks with exact file paths and code. Plan lives at `docs/superpowers/plans/YYYY-MM-DD-<feature>-plan.md`.
3. **subagent-driven-development** or **executing-plans** to ship the plan. Each task gets a fresh subagent, then spec-compliance review, then code-quality review.

When in doubt, prefer one cohesive plan that produces shippable software. If the spec covers multiple subsystems, split into sequential plans (e.g. `plan-1-foundation`, `plan-2-content-overlay`).

## Where things live

```
docs/superpowers/specs/    Design specs (the "what" and "why")
docs/superpowers/plans/    Implementation plans (the "how", TDD-driven)
docs/SMOKE.md              Manual pre-release smoke checklist
src/background/            Service worker and its modules
src/shared/                Types, message contracts, config (columns, windows, perModes)
src/content/, src/pages/   Yahoo content script and per-page logic (Players, My Team)
src/ui/                    Shadow-DOM UI factories (filter bar, spider tooltip, wrong-tab banner)
rules/                     declarativeNetRequest static rule files
test/unit/                 Vitest unit tests, one per source module
.github/workflows/         CI
```

Each source file has one clear responsibility. Keep files small and focused. Only the two entry points wire modules together: `src/background/index.ts` for the service worker and `src/content/index.ts` for the content script.

## TDD discipline

For any module with logic (anything that is not pure config or static JSON), follow red-green-refactor:

1. Write the failing test first.
2. Run it. Confirm it fails for the right reason (missing module, wrong assertion).
3. Write the minimum implementation that makes the test pass.
4. Run the test. Confirm green.
5. Commit.

The plan format already encodes this as numbered steps with fenced code blocks. Treat plan code blocks as authoritative. If you find a real issue with a plan step, stop and surface it before deviating.

The entry points (`src/background/index.ts`, `src/content/index.ts`) have no unit tests. They are verified via the `docs/SMOKE.md` checklist instead, because mocking the entire SW environment costs more than it pays back.

## Before committing

Run all three. Any failure blocks the commit.

```bash
npm run typecheck
npm test
npm run build
```

CI runs the same chain. Keep it green.

## Code organization rules

- `noUncheckedIndexedAccess` is enabled. Array and object index reads return `T | undefined`. Use non-null assertions (`!`) only when you have already established the index is in range (e.g. inside a fully populated DP table).
- Local imports use `.js` extensions even though the source files are `.ts`. This is required for the NodeNext / Bundler module resolution we use.
- Type imports use `import type { ... }` syntax. Mixed value-and-type imports are fine.
- Do not name new types `Request` or `Response`. The TS DOM lib defines those globally and our code already collided once. Use `MessageRequest`, `MessageResponse`, or domain-specific names.

## Configurability

Adding a new advanced column, time window, or per-mode is a one-line config change, not a code change:

- New column: append to `ADVANCED_COLUMNS` in `src/shared/columns.ts`.
- New window (e.g. Last 7): append to `WINDOWS` in `src/shared/windows.ts`.
- New per-mode: append to `PER_MODES` in `src/shared/perModes.ts`.

The filter bar, cache keys, table columns, and tooltip rows all read from these configs.

## Technical gotchas (battle-scarred)

**nba.com/stats has aggressive bot detection.** All of the following must be true for requests to succeed from a Chrome MV3 extension:

1. `host_permissions` in the manifest includes `https://stats.nba.com/*`.
2. The fetch happens from the service worker, not a content script (content scripts hit CORS).
3. The `rules/nba-headers.json` declarativeNetRequest file sets `Origin`, `Referer`, `User-Agent`, `Accept`, `Accept-Language`, `x-nba-stats-origin: stats`, `x-nba-stats-token: true`.
4. The same DNR file removes `Sec-Fetch-Site`, `Sec-Fetch-Mode`, `Sec-Fetch-Dest`, and the `sec-ch-ua-*` family. Without removal, Akamai Bot Manager identifies the request as an extension fetch and returns 503 "Content Unavailable" with a Bot Manager challenge page.

**Dynamic `import()` is not allowed inside a service worker.** The HTML spec forbids it. To expose internal functions for SW DevTools smoke testing, attach them to `globalThis.hoopradar` in `src/background/index.ts`. Do not call `await import(...)` from SW code.

**`chrome.runtime.sendMessage` called from inside the same SW does not loop back** to that SW's `onMessage` listener. It dispatches to other contexts (content scripts, popups). For SW-internal smoke tests, call handlers directly via `hoopradar.*` debug handles instead.

**Yahoo player IDs are not NBA player IDs.** The Yahoo to NBA mapping is built once per season via `buildMapping(yahoo, nba)` in `src/background/playerMapping.ts` and persisted in `chrome.storage.local` keyed by season string (e.g. `hoopradar.mapping.2025-26`). The content script scrapes the Yahoo players and sends `bootstrapPlayers`; `bootstrapPlayers` in `src/background/mappingService.ts` fetches the NBA list and runs the matcher. `buildMapping` is pure and independently testable.

**The NBA player list (`commonallplayers`) is cached once per season and only refreshed when the filter bar's Refresh button is clicked** (which sends `bootstrapPlayers` with `forceFresh: true`). Without that user action, a player who joins an active roster mid-season after the cache was first built will never be mapped, even on subsequent page loads. We do not filter on `ROSTERSTATUS` either: injured, two-way, and G-League-assigned players are still included as long as their `TEAM_ABBREVIATION` is populated, because the mapping algorithm in `playerMapping.ts` already requires a Yahoo-side team match to land a hit.

**Yahoo renames CSS classes periodically.** Page detection and element selection inside content scripts must be href-based (`a[href*="/nba/players/"]`), not class-based.

**Yahoo's My Team page has same-URL sub-tabs.** Clicking "Stats" vs "Projected Stats" vs "Average Stats" swaps the visible table in-page; the URL does not change. The active top tab is marked by a `Selected` class on the wrapping `<li class="Navitem ...">`. The default sub-tab is marked by `Default-selected` (a hint, not real selection, present even when the parent tab is not visible). The currently-active sub-tab uses `Selected` instead. Detection should use `classList.contains("Selected")` exact-token matching, NOT a regex that would also catch `Default-selected`. Tab switches trigger no navigation event, so a `MutationObserver` watching class/aria attributes is the only way to react to them. See `src/content/myTeamTab.ts`.

**Yahoo's active-sort header contains a Private-Use-Area Unicode glyph.** When a column is the active sort, its `<th>` includes a `<span class="arrow">` with an icon-font character in U+E000-U+F8FF. Any code that reads header `textContent` for column-name matching must strip PUA characters first (see `buildHeaderIndex` in `src/content/injectColumns.ts`); otherwise the sorted column maps to a name like `"PTS"` that no consumer expects.

**Yahoo renders two anchors per player, both carrying `data-ys-playerid`.** The player-name link points at `/nba/players/<id>`; the note/news icon beside it points at `/nba/players/<id>/news` and opens Yahoo's own latest-news popup. They also share the same `id` and `data-ys-playernote-view` attributes, so neither id nor those attributes disambiguate them. Any hover/click handler that targets `a[data-ys-playerid]` (e.g. the spider tooltip in `src/ui/spider-tooltip.ts`) must reject the note anchor by its `/news` href segment, or hovering the news icon will trigger player UI. Distinguish by href, not CSS class.

**Yahoo's sort is server-side.** Clicking a stat header navigates to `?sort=...&sdir=...`, which triggers a full page reload. Client-side stat overrides update displayed values but do not trigger Yahoo's sort. After our overrides we re-sort the tbody ourselves (`detectActiveSort` + `reSortBy` in `src/pages/players.ts`), preserving the user's chosen direction inferred from the existing row order.

**`chrome.storage` is unavailable to content scripts in some Chrome MV3 builds** even with the `storage` permission granted. The shared `loadSettings`/`saveSettings` helpers detect this at runtime and fall back to `chrome.runtime.sendMessage({type: "getSettings" | "saveSettings"})`. SW-side handlers read/write `chrome.storage.sync` directly. Don't call `chrome.storage` from content scripts; always go through the settings helpers.

**Custom elements (`customElements.define`) are unreliable in content-script isolated worlds.** Build UI as plain `<div>` elements with shadow DOM via a factory function (`createFilterBar` in `src/ui/filter-bar.ts`). Shadow DOM works on any HTMLElement and preserves style isolation.

**Chrome ignores `@font-face` declared inside a shadow root.** The radar card's Barlow fonts are therefore declared once in Yahoo's own document by `ensureRadarFonts` (`src/ui/radar-fonts.ts`), with URLs from `chrome.runtime.getURL`, served from `public/fonts` through `web_accessible_resources`. The family names carry a `HoopRadar` prefix so they cannot clash with fonts Yahoo loads. Vite also copies `public/` to the dist root, so the files appear twice in the build (as the icons already do); that is harmless.

**The share image is a snapshot of the card's own DOM in an SVG `foreignObject`.** `prepareShareClone` (`src/ui/share-clone.ts`) copies the pinned card, and `renderSharePng` (`src/ui/share-render.ts`) draws it to a canvas. Inside an SVG image nothing external loads, so fonts and the logo are embedded as data URLs (`embeddedFontCss`, `logoDataUrl`). Type-only selectors such as `.window svg` failed to apply there in the spike, so share-only fixes go in `SHARE_STYLES` with class selectors. Change the card's look in `RADAR_STYLES` and the image follows; never keep a second copy of the layout. There is no Save: Yahoo serves its pages with a CSP sandbox that lacks `allow-downloads`, so an `<a download>` click from the content script is silently blocked (console: "Download is disallowed ... sandboxed"). Copy to clipboard works. Saving would need the `downloads` permission or an extension tab; the owner chose copy only (2026-12-08).

**Yahoo's main content column is narrower than `Page-wrap` to reserve a right-rail.** The empty rail leaves visible white space. To reclaim it for wider tables, walk up the ancestor chain from the table looking for the "narrowing point" (the first level whose parent is significantly wider) and override its `width` with `!important`. Stop at the narrowing point; widening further pushes Yahoo's header/nav into the viewport edges. See `ensureTableFits` in `src/pages/players.ts`.

**Yahoo stat cells have no `data-stat` attribute.** Find a target stat cell by matching the header row's text against an nba-key-to-Yahoo-label map (`yahooHeader` field on `BASE_OVERRIDE_COLUMNS` in `src/shared/columns.ts`). Yahoo's labels differ from nba.com keys in places: `ST` (not `STL`), `3PTM` (not `3PM`). Header labels also have decoration: a trailing `*` for projected-stat columns (`GP*`, `FTA*`) plus the sort-arrow PUA glyph noted above; strip both before matching.

**Yahoo wraps each stat cell's value in a `<div>`.** Override the inner `<div>`'s `textContent`, not the `<td>`'s. Clobbering the cell directly removes the wrapper and breaks Yahoo's styling.

**Ratio stats are scale-invariant across PerMode.** `EFG_PCT`, `TS_PCT`, `USG_PCT`, `FG_PCT`, `FT_PCT`, `FG3_PCT` are all ratios or per-possession rates. Changing `PerMode` (Per Game / Per 36) does not change their values, only counting stats (PTS, REB, AST, etc.) scale. nba.com returns identical numbers for these columns regardless of `PerMode`. This is correct behavior, not a bug. The window (Season / L5 / L10) does change them because the game sample changes.

**nba.com's `MeasureType=Advanced` ignores `PerMode` for counting stats.** A request with `PerMode=PerGame` against `MeasureType=Advanced` correctly honors PerMode for advanced fields (EFG_PCT, TS_PCT, USG_PCT, OFF_RATING, etc.) but returns season totals for the counting stats it incidentally includes (FGM, FGA, FTM, FTA, PTS, etc.). `MIN` is the exception: Advanced `MIN` is minutes per game, and it stays the same in every PerMode, whereas Base `MIN` scales with PerMode (verified live 2026-10-24). The shading's small-sample rule relies on this (`ADV_MIN` in `mergeStats.ts`). The `MeasureType=Base` request honors PerMode correctly for everything. The fix: when merging the two responses in `mergeBaseAndAdvanced` (`src/background/mergeStats.ts`), seed with Advanced first, then let Base overwrite on the overlap. Base wins on counting stats; Advanced's unique fields remain untouched.

**nba.com's `LastNGames` is the team's last N games, not the player's.** A player who sat out 2 of Houston's last 5 gets 3 games. HoopRadar's L5 and L10 mean each player's own last games, so they come from league-wide `playergamelogs` (`src/background/nbaGameLogs.ts`), calculated in `src/background/ownWindows.ts` and cached in `src/background/ownWindowsStore.ts` under `own:` keys. Do not use `LastNGames` for them, even as a fallback. Percentages come from totals, and USG% is possession-weighted. Each download is 10 to 13 MB by the end of a season. 403 and 429 are never retried, because a block on the user's IP cannot be rolled back.

**`ensureTableFits` must measure widths in one pass before mutating.** Yahoo's flex/grid containers reflow when you set `width:100%` on a child, which changes parent computed widths mid-walk. The function in `src/pages/players.ts` collects the full ancestor chain and original widths first, finds the narrowing point (first ancestor whose width is at least 1.05x its deeper neighbor's), then applies styles in a separate pass. Mutating during the walk was the source of two bugs: missing the narrowing point entirely on My Team, and detection threshold creep (1.2 -> 1.1 -> 1.05).

**The matchup forecast's schedule comes from the stats API, not nba.com's CDN.** `stats.nba.com/stats/scheduleleaguev2?LeagueID=00&Season=<season>` goes through the stats throttle, once a day. The CDN's `scheduleLeagueV2.json` also loads from the extension (with a header rule), but needs a new `cdn.nba.com` host permission, and a new host permission disables the extension for existing users on update until they re-approve it. Only regular-season game ids (`002...`) count: the NBA Cup final (`006...`) is in the schedule but doesn't count in fantasy.

**Yahoo's "Remaining" counts the games that fit the daily lineup.** Today it follows the lineup as set: a player benched today doesn't count, even with an open slot. Later days count as many games as fit the active slots by position, bench players included. Removed (`--`), IL and Out (`O`) players never count (checked live 2026-12-10). HoopRadar's check fills today's slots too, so ours being higher than Yahoo's means a benched player with a game could still be started; the note says so. The forecast also lets bench players start (owner's rule: some GMs bench players until the last minute), filling each day's active slots by position, best first by L10 minutes (`src/shared/matchupLineup.ts`). Out and long-absent players never start.

**Yahoo's Matchups page: the panel is on the Totals view only (`date=totals`).** Totals has the week so far. The Live view (`/matchup` with no `date`) was redesigned in Dec 2026: it is drawn by script after load, its `Team` header is a `<td>`, and its player links carry only `data-ys-playerid` with no href. Since the panel doesn't update live anyway, the owner chose Totals only (2026-12-11); Live and single-day tabs (`date=YYYY-MM-DD`) get no panel. Yahoo's week arrows link to `?week=N` with no `date` yet open that week on Totals, so a page with no `date` gets the panel when the Totals tab's `<li>` has the `Selected` class. Tables are found by structure: the totals table is headed `Team` with two rows and no player links; the roster tables are headed `Pos`. Categories are matched by each header's `title` (Yahoo's full name, e.g. "Field Goal Percentage"), with the short label as a fallback; a trailing `*` marks a non-scoring column.

## What is and is not in scope

In scope:

- The two Yahoo pages explicitly listed in the spec (`/team`, `/players`).
- The three advanced columns (eFG%, TS%, USG%), three windows, two per-modes.
- The hover-preview-plus-click-to-pin spider tooltip (Season, L10, L5 overlaid), which replaced the planned table tooltip.
- The matchup forecast on Yahoo's Matchups page (`/matchup`), per `docs/superpowers/specs/2026-12-10-matchup-forecast-design.md`. Nothing else on that page.

Deferred (v2 or later, listed in the spec's Future Work):

- Draft pages, and anything on the Matchups page beyond the forecast.
- Injury alerts from external sources.
- Custom column picker UI.
- Per-category fantasy scoring weights.

Do not implement deferred features without an updated spec.

## License

MIT. See `LICENSE`.
