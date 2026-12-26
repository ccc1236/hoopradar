# Smoke Test: Plan 1

Run this manually after a `npm run build` + load-unpacked, before tagging a Plan 1 release.

**About the SW console:** Chrome's DevTools may show `allow pasting` as a warning when you first paste into the console. Type the literal words `allow pasting` and press Enter once to unblock pasting for the session.

**Why we don't use `chrome.runtime.sendMessage` here:** `chrome.runtime.sendMessage` called from inside the service worker itself does **not** dispatch to its own `onMessage` listener; it sends to other contexts (content scripts, popups). In Plan 1 those don't exist yet, so any `sendMessage` call from the SW console will fail with `"Could not establish connection"`. We call the handler directly via the `hoopradar` debug surface instead. The `onMessage` listener is still wired and will be exercised by Plan 2's content script.

## 1. Service worker starts cleanly

- Open `chrome://extensions`, find HoopRadar, click "service worker" (or "service worker (inactive)", clicking wakes it).
- DevTools console: expect `[HoopRadar] service worker booted`.

## 2. nba.com/stats fetch succeeds (no mapping yet)

In the SW console:

```js
await hoopradar.getPlayerStats({
  type: "getPlayerStats",
  yahooIds: ["unknown"],
  window: "Season",
  perMode: "PerGame",
});
```

Expected:
- Returned value: `{type: "getPlayerStatsResponse", byYahooId: {unknown: null}, fetchedAt: <ms>}`
- Network tab: two 200 responses from `stats.nba.com/stats/leaguedashplayerstats` (one Base, one Advanced).
- Repeating the call within 6h hits cache (no new network request).

## 3. Force-fresh bypasses cache

```js
await hoopradar.getPlayerStats({
  type: "getPlayerStats", yahooIds: [], window: "Last5", perMode: "Per36", forceFresh: true,
});
```

Expected: new network requests even if the previous Last5+Per36 call was cached.

## 4. Bad request gracefully rejected (via the message-listener path)

To exercise the message-listener path (which Plan 2's content script will use), open any page where the extension's content scripts will eventually run: for v0.0.1, the simplest is to open `chrome://extensions/` itself won't work (chrome:// is privileged). Skip this step in Plan 1 smoke; it will be covered by Plan 2 once a content script exists.

If you want to spot-check the type guard now, call it directly:

```js
const { isGetPlayerStatsRequest } = await import(
  chrome.runtime.getURL("assets/messages.js")
);
isGetPlayerStatsRequest({ type: "garbage" }); // → false
```

(The exact `assets/messages.js` filename may include a content hash, find it via `chrome://extensions` → HoopRadar → inspect → Sources → assets/.)

## 5. Manual mapping smoke

Dynamic `import()` is forbidden inside service workers (HTML spec), so we
call `saveMapping` via the `hoopradar` debug object instead:

```js
await hoopradar.saveMapping("2025-26", [
  { yahooId: "luka", nbaId: 1629029, name: "Luka Dončić", matchedBy: "manual" },
]);
await hoopradar.getPlayerStats({
  type: "getPlayerStats",
  yahooIds: ["luka"],
  window: "Season",
  perMode: "PerGame",
});
```

Expected: `byYahooId["6015"]` is a populated `PlayerStatRow` (name, teamAbbr, stats with PTS/REB/AST/EFG_PCT/TS_PCT/USG_PCT, etc.) instead of `null`.

## 6. Cache inspection

```js
// Confirm the cache layer is alive:
await hoopradar.cache.get("lps:2025-26:Base:PerGame:0"); // returns the cached rows array
```

A non-null return after step 2 confirms IndexedDB persistence is working.

---

# Smoke Test - Plan 2

Run after `npm run build` and reloading the unpacked extension.

## 1. Navigate to your league's Players page

Visit `https://basketball.fantasysports.yahoo.com/nba/<leagueId>/players`.

Expected within ~2s of page load:
- A horizontal HoopRadar filter bar appears above the stats table.
- Three new column headers (eFG%, TS%, USG%) appear at the right edge of the table header.
- Each player row has three new cells with real values (e.g. `.563`, `.617`, `36.8`). Mapped players show numbers; unmapped show `-`.
- The traditional stat cells (PTS, REB, AST, etc.) match nba.com Season + Per Game numbers (since Season + PerGame is the default filter).
- Yahoo's native stat-range filter is greyed out with "(HoopRadar active)" appended.
- Search for a player name and press Enter (URL becomes `/playersearch?...&search=<name>`): the filter bar, columns and hover card still appear. Clear the search and press Enter: they appear again on the full list.

## 2. Change the window dropdown to "L5"

Within ~1s:
- Every cell repaints with Last-5-games values.
- The status pill shows "Updated <time>".
- A new pair of nba.com requests fires (visible in DevTools Network if the page is open).

## 3. Switch per-mode to "Per 36"

Cells re-paint with per-36-minute values. Round-trip should be sub-second (cache hit).

## 4. Click the refresh button

Even though the cache is warm, a fresh network request fires. The cells re-paint (likely identical values, but a new `fetchedAt`).

## 4.5 My Team page defaults to a banner, not the overlay

- Load the My Team page fresh. By default Yahoo opens "Stats > Today", which shows live game-day numbers; HoopRadar should NOT overlay there.
- Confirm: no filter bar on the table; instead a small banner reads "HoopRadar shows on Average Stats > {season} Season. Click to switch." with a Switch tab button.
- Click the Switch tab button. Yahoo should swap to Average Stats > {season} Season, and the banner should be replaced by the full HoopRadar filter bar with the overlaid columns.
- Click the "Stats" tab again. Banner should reappear, filter bar should disappear.
- Click any other sub-tab under Average Stats (e.g. Last 7 Days). Banner should reappear (only the current-season sub-tab triggers the overlay).

## 5. Navigate to My Team

Same overlay applies. Bench and starter rows both get HoopRadar columns.

## 6. Reload the page

Filter selections persist (chrome.storage.sync). Last5/Per36 should be pre-selected.

## 7. Service worker debug

Open the SW DevTools. Run:
```js
await hoopradar.loadMapping("2025-26");
```
Expected: an array with one entry per Yahoo player you have viewed across My Team and Players. Length grows as you visit different pages and rosters.

## 8. Sort interaction

Click the **PTS** column header on Yahoo (descending sort). Reload if the click triggers a Yahoo navigation; the sort persists in the URL.

- Switch the Window dropdown to L5: rows should re-sort so the highest L5 PTS player is on top.
- Switch back to Season: rows re-sort by season PTS.
- The values shown in the PTS column are the filtered values (not stale), AND the row order reflects those filtered values.

Repeat for ascending sort: click PTS twice to flip Yahoo to ascending. After reload, the same filter-changes-trigger-resort behavior applies, in ascending order.

## 9. Layout / breathing room

- Initial page load: no horizontal scrollbar.
- The stats table area is wider than Yahoo's default (claims the right-rail's empty space) but with roughly 200 px of white margin on each side.
- On an ultra-wide monitor (viewport > 2400 px), the table caps at 2400 px and centers.
- Yahoo's outer chrome (top branding bar, navigation) stays at its original centered width; only the main content column widens.

## 9.5 Refresh button rebuilds the NBA player list

- With a known unmapped player (one whose spider says "No NBA mapping for this player yet."), click the Refresh button in the filter bar.
- Open that player's spider tooltip again. If the player has since been activated on an NBA roster (or was previously hidden by the old ROSTERSTATUS filter), they should now map and render polygons normally.
- If they still show "No NBA mapping", the player genuinely isn't in nba.com's commonallplayers response (e.g. true G-League-only signing). Not a bug.

## 10. Spider tooltip

On any My Team or Players page, with the filter bar mounted:

1. Hover any player name for ~400 ms. A radar card appears below the anchor: the Sage slab (grey-green case, dark name plate, court-blue border), a verdict banner, the radar, and the hint "Click the name to pin and see the biggest moves".
2. The card shows three polygons (Season grey dashed, L10 amber, L5 blue with dots) with 9 axes (3PTM at top, clockwise through PTS, REB, AST, STL, BLK, TO down-arrow, TS%, USG%) and Season, L10 and L5 values stacked under each label.
3. Move the cursor away from both the anchor and the card. Card disappears.
4. Click the player name. The card widens into the landscape pinned card (verdict, biggest moves table and footnote on the right), and the X appears on the name plate. Yahoo's player-page navigation does not fire.
5. Press ESC. Card disappears.
6. Click a different player name. Previous pin closes; new pin opens.
7. Click the X. Card disappears.
8. Click outside the card (any non-anchor area). Card disappears.
9. With a card pinned, change the per-mode in the filter bar. The polygons and raw values refresh.
10. Pick a player you know is rostered very lightly (low GP). One of L5 or L10 should render with its legend entry dimmed and that polygon omitted.
11. If you have any unmapped players, hover one. Card body reads "No NBA mapping for this player yet."

Smoke-passes if all 11 steps succeed.

## 11. Spider axis detail popout

On any My Team or Players page, with a spider card pinned (click the player name):

1. Pin a player's spider card (click the player name).
2. Click each axis in turn. Confirm the strip at the bottom right (in place of the footnote) shows Rank (Nth of N), League avg, Player, Percentile, and that the clicked axis highlights.
3. Click the active axis again. Confirm the strip closes and the footnote returns.
4. With the strip open, change the filter bar Window (Season / L5 / L10). Confirm the strip's numbers and the window label update with no page reload and no visible refetch flicker.
5. Change the filter bar Per-mode (Per Game / Per 36). Confirm counting-stat rows (PTS, REB, etc.) rescale while ratio rows (TS%, USG%) hold steady, and the strip stays open.
6. Find a player with no games this season (L5 now reaches back past injuries, so a returning player no longer qualifies). Select L5, click an axis, confirm the strip shows "STAT - no L5 data".
7. Hover a player name without pinning. Confirm clicking an axis on the hover-preview card does nothing (no strip).

Smoke-passes if all 7 steps succeed.

## 12. Advanced column shading

1. On Players, eFG% and TS% cells show pastel fills from red through yellow (league average) to green. USG% cells show light to deeper blue. Text stays dark and readable on every fill.
2. A low-minutes or rarely used player shows one small dark dot in the top-left of the USG% cell (not on eFG% or TS%). Hovering it reads like `Small sample: 2 games, 6.0 MPG`.
3. Switch Season, L10, L5: colours change (each window has its own baseline).
4. Switch Per Game, Per 36: colours and dots stay the same. If the shading disappears entirely in any PerMode (no fills, no dots), the Advanced minutes assumption is wrong: every player is being judged a small sample, which leaves no baseline (see the 2026-10-24 shading design).
5. Unmapped players and players with no nba.com row show a plain `-` with no fill and no dot.
6. Repeat 1 and 2 on My Team, Average Stats > current season.

## 13. Own-game L5 and L10

1. Pick a player who has missed recent team games. His L5 numbers match the average of his own last 5 games on his nba.com game log, not his team's last 5.
2. In the service worker console, `hoopradar.getPlayerStats({ type: "getPlayerStats", yahooIds: ["<id>"], window: "Last5", perMode: "PerGame" })` shows `GP` 5 on his row (when he has 5+ games).
3. Switch L5, L10, Per Game, Per 36: numbers update and shading and radar work. Every L5/L10 load shows "Loading game logs..." until it finishes; it stays brief unless a new download is needed.
4. Open the radar card of a player out for more than two weeks. Under the name: `Last played <date> (<n> weeks ago)`, with his numbers still shown. A player who played recently has no such line.
5. Offline test: load L5 once, wait for the data to age or clear only the network (DevTools, service worker, Offline), click Refresh. The filter bar reads `Couldn't update. Showing data from <date>` and the numbers stay.
   Hover a player: the radar card's name plate shows the same `Couldn't update. Showing data from <date>` line.

## 14. Radar card verdict and glide

1. A player trending up shows a green banner `▲ n/9 TRENDING UP`; one cooling off a red `▼ n/9 COOLING OFF`; a flat one a grey `= n/9 STEADY` (mixed ones read `Mixed: up on ...`).
2. A player out for more than two weeks shows a grey `OUT SINCE <date>` banner, `His last 5 are from before then`, and the last-played line in the name plate.
3. Pin near the right edge of the window: the card grows to the left. Narrow the window under about 700px and pin: it stays portrait with the table under the radar.
4. The glide: hover, then click the name. The case springs wider, the banner slides right, a sheen passes, the grade pops, the rows drop in and the numbers count up. X, ESC and clicking outside fade the card out.
5. Turn on reduced motion in the OS: pinning and closing switch instantly.
6. In DevTools, the name and headline use `HoopRadar Barlow Condensed` (Elements, Computed, Rendered Fonts), not a fallback.

## 15. Share card

Use four players: one Trending up, one Cooling off, one still out (banner reads `OUT SINCE <date>`), and one showing saved data (turn on Offline in DevTools, click Refresh, then pin).

1. Hover a player: no share icon on the preview. Pin him: a share icon appears in the name plate, left of the close button.
2. Click the icon: a menu lists `Copy wide` and `Copy tall`. Press Escape: only the menu closes; the card stays pinned. Click elsewhere on the card: the menu closes, the card stays pinned.
3. `Copy wide`, then paste into a chat or X: the image is the pinned landscape card, Barlow fonts (condensed name and verdict), radar centred, final bar numbers, no close button or share icon. Under it: the logo and `hoopradar.app`, and `<season> · <Per mode> · As of <date>` over `Data: nba.com. Not affiliated with Yahoo or the NBA`. The plate briefly reads `Copied`.
4. `Copy tall`: the same card in its portrait layout (verdict, radar, biggest moves, footnote), strip stacked under it.
5. Pin a player and pick `Copy wide` straight away, during the glide: the pasted image still shows the finished card with final numbers.
6. Still-out player: the image keeps the `OUT SINCE` banner and the last-played line. Saved-data player: the image keeps `Couldn't update. Showing data from <date>`, and the strip's `As of` is that date.
7. Open an axis (click a radar label), then copy: the image shows the footnote, not the axis detail, and no axis is highlighted.
8. A player with no Season data (only if one turns up): the menu offers only `Copy tall`.

## 16. Matchup forecast

Use a head-to-head categories league, mid-week, on your own matchup.

1. Open the Matchups page from the league and click the `Totals` tab (`date=totals`). A HoopRadar panel appears directly above Yahoo's team totals table: dark plate `HoopRadar · Week <N> forecast · L10` over `Win <p>%`, a Win / Draw / Lose bar with its legend, `MOST LIKELY <a>-<b> <p>%` in its own column to the right of the bar (score large), and one chip per scoring category in Yahoo's column order. Yahoo's table is unchanged.
2. Reload: the numbers don't change.
3. Click the `Live` tab or a single-day tab (e.g. `Thu 12/10`): no panel.
3b. From Totals, click the week arrow to next week: Yahoo opens it on Totals (no `date` in the address) and the panel shows.
4. A category you clearly lead with few games left reads high and green; one you clearly trail reads low and red.
5a. Hover `MOST LIKELY`: a dark popover lists up to 5 final scores, most common first, each marked Win, Loss or Draw with a bar and %, and `in 10,000 simulated weeks · top <n> cover <p>%`. The first row matches the score shown. It sits above Yahoo's table, not under it.
5b. Hard-reload the Totals tab right after reloading the extension (cold data): while the forecast loads, a blue ring spins around Yahoo's round `vs` badge between the scores. It disappears when the panel (or the "could not be loaded" note) appears, and the badge looks as before.
5. Hover `Win <p>%`: `Each player's L10 games replayed 10,000 times · <yours> vs <theirs> games left`.
6. Games-left check: the hover counts starts after each day's lineup fill (bench players included). Yahoo's `Remaining` counts the games that fit the daily slots (whole roster but IL and Out players), so the note `<team> games left: ours <n>, Yahoo <m>` should not appear. If it does, our schedule disagrees with Yahoo's: note which team and day.
6b. A team with more players than active slots on some days: no note, and the hover count matches Yahoo's `Remaining`.
6c. Bench a player who has a game today and would fit an active slot: the note at the top of the panel reads `<team>: 1 more game if a benched player is started`.
7. The opponent's players appear without ever visiting the Players page (they are matched to nba.com on first open).
8. A league with an unsupported category (Games Started, Technical Fouls, Ejections, Flagrant Fouls): that chip shows `-` and the bar is replaced by `Week odds unavailable: <label> not supported`. A league using an extra supported category (3PA, 3PT%, OREB, DREB, PF, DD, TD, MIN, GP, times fouled out) shows a % for it; if it shows `-`, Yahoo's header name differs from the settings screen.
9. Last week's matchup (finished): no panel.
10. DevTools Offline, then reload a Matchups page you opened before: the plate shows `Couldn't update. Showing data from <date>`; with nothing saved, the panel reads `Forecast unavailable: nba.com data could not be loaded`.

## Known limitations (current build)

- **eFG% / TS% / USG% are not sortable.** Clicking those headers does nothing. Sort applies only to Yahoo's native columns. Deferred indefinitely; see `docs/ROADMAP.md`.

For shipped releases, see [`../CHANGELOG.md`](../CHANGELOG.md). For future plans, see [`ROADMAP.md`](ROADMAP.md).
