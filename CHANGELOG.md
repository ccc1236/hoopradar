# Changelog

## v0.3.14 - 2026-12-26

- While the matchup forecast loads, a blue ring spins around Yahoo's round "vs" badge between the two scores. It goes away when the forecast (or its error note) appears.

## v0.3.13 - 2026-12-17

- The radar card's threes axis is now labelled 3PTM, the same as Yahoo's column, instead of 3PM.

## v0.3.12 - 2026-12-14

- The matchup forecast's Win / Draw / Lose bar now always fills its full width. Its segments were sized from the rounded percentages, so when those added up to 99% a sliver of grey showed at the right end.

## v0.3.11 - 2026-12-11

- The radar card's fonts now load from an address that changes every browser session, so a Yahoo page can't use a fixed address to check whether HoopRadar is installed. Nothing changes in how the card looks.

## v0.3.10 - 2026-12-11

- Hover the matchup forecast's `MOST LIKELY` score to see the 5 most common final scores in the 10,000 simulated weeks, each marked win, loss or draw, with how much of all weeks they cover. The shares are out of all weeks, so `6-5 20%` means 1 week in 5 ends exactly 6-5.

## v0.3.9 - 2026-12-11

- The matchup forecast shows again on weeks you reach with Yahoo's week arrows. The arrows open the week on the `Totals` tab without saying so in the address, and v0.3.8 missed that.

## v0.3.8 - 2026-12-11

- The matchup forecast now shows on the Matchups page's `Totals` tab only. Yahoo redesigned the `Live` tab, and the forecast doesn't update during games anyway, so `Live` and single-day tabs show no panel, and HoopRadar no longer loads the Totals page in the background there.

## v0.3.7 - 2026-12-10

- The games-left notes move to the top of the matchup forecast panel, right under Yahoo's Remaining bar: yours on the left, your opponent's at the right edge.
- The note now reads `Team A: 10 more games if benched players are started`.

## v0.3.6 - 2026-12-10

- The two games-left notes under the matchup forecast now share one line, like Yahoo's Remaining bar above them: yours on the left, your opponent's at the right edge. The panel is shorter again.

## v0.3.5 - 2026-12-10

- The notes under the matchup forecast's category chips are darker and a little larger, so they're easier to read.

## v0.3.4 - 2026-12-10

- The matchup forecast's most likely score moves out of the legend into its own column beside the Win / Draw / Lose bar, with the score in large type (`MOST LIKELY 4-6 37%`).

## v0.3.3 - 2026-12-10

- When nba.com can't be reached, the matchup forecast no longer leaves a "Failed to fetch" entry in the Errors list on `chrome://extensions`. The panel still shows `Forecast unavailable: nba.com data could not be loaded`.

## v0.3.2 - 2026-12-10

- When the matchup forecast counts more games than Yahoo's `Remaining`, the note now says why: you have a benched player with a game who would fit an active slot, for example `Team A: 1 more game if a benched player is moved in`. Yahoo counts today's lineup as it is set; the forecast assumes you'll make the move.

## v0.3.1 - 2026-12-10

- The matchup forecast's games-left check no longer reports a false mismatch for a team with more players than active slots on a game day. Yahoo's `Remaining` only counts the games that fit each day's lineup, and the check now does the same. The forecast itself was already right.

## v0.3.0 - 2026-12-10

Matchup forecast.

- On Yahoo's Matchups page, a HoopRadar panel above the team totals shows your chance to win each scoring category (green safe, amber swing, red lost) and your chance to win, draw or lose the week, with the most likely final score.
- The odds come from replaying each player's last 10 games over the games he has left this week, 10,000 times. Hover the headline to see how many games each side has left.
- Bench players count: each remaining day, the players with a game fill your active slots by position. Out, IL and long-absent players don't play.
- Works with every Yahoo category nba.com data can compute (24 of 28). Games Started, Technical Fouls, Ejections and Flagrant Fouls show `-`, and the week odds are left out in leagues that score them.
- Shows on the Live and Totals tabs, not on single-day tabs or finished weeks.
- One small extra nba.com request a day, for the NBA schedule.

## v0.2.14 - 2026-12-08

Share the radar card.

- A share icon on the pinned radar card copies the card as an image, ready to paste into X, Discord or your league chat. Pick **Copy wide** (the card's landscape layout) or **Copy tall** (its portrait layout).
- The image is the card exactly as you see it, with final numbers, and a slim strip underneath: `hoopradar.app`, the season, Per mode and the date of the data, and a note that the data comes from nba.com and HoopRadar is not affiliated with Yahoo or the NBA.
- No league, team or manager names appear on the image.
- There is no Save option: Yahoo's pages block downloads from extensions. Paste the image anywhere and save it from there if you want a file.

## v0.2.13 - 2026-12-08

- HoopRadar now works on the Players page after a name search. Searching (or clearing the search) took you to Yahoo's search results page, where the columns and hover card did not appear until you left the page and came back.

## v0.2.12 - 2026-12-05

Radar card name plate fixes.

- The name plate is left-aligned again. It was picking up Yahoo's centred page text.
- The plate shows the player's positions from Yahoo (for example `SAC · SF,PF · PER GAME`). It used to leave the slot empty, because nba.com's stat tables carry no position.

## v0.2.11 - 2026-12-05

Small fixes to the radar card and the stats table.

- When nba.com can't be reached and the card falls back to saved L5/L10 numbers, its name plate now says `Couldn't update. Showing data from Nov 3`, like the filter bar does.
- A player with no stat in both windows reads "Not enough games yet" instead of `= 0/0`.
- One "Loading..." line while a card loads, instead of two.
- A card closed mid-glide stops where it is and fades, instead of jumping to its final shape first.
- If Yahoo renames its stat headers so that none match, HoopRadar says so in the browser console instead of quietly skipping the columns.
- If nba.com ever drops the player id column, the load fails with a clear error instead of every player showing "-".

## v0.2.10 - 2026-12-05

Wording fix on the radar card.

- A player whose last game is old (more than two weeks ago, or 8+ team games missed) is still out, so his banner now reads `OUT SINCE OCT 12` with `His last 5 are from before then`. It used to say "Back from absence", which described the opposite.

## v0.2.9 - 2026-12-05

Housekeeping after the radar card redesign.

- No more red `Failed to load resource ... 404` lines for `/assets/*.js` in the browser console on Yahoo pages. The build added preload hints for HoopRadar's own files to Yahoo's page, so Chrome looked for them on Yahoo's site. The files always loaded fine from the extension; the hints are now off.
- The README's radar card picture shows the new design.

## v0.2.8 - 2026-12-05

A redesigned radar card that tells you whether to act.

- The card has a new look: a light green-grey case with a dark name plate, in the Barlow fonts (now bundled with the extension).
- A verdict sits on top of every card: **Trending up** (green), **Cooling off** (red) or **Steady** (grey), with a count such as `▲ 6/9`. It compares each stat's league percentile in his last 5 games with his season; a change of 5 points or more counts as up or down. A player whose last game is old shows **Back from absence** instead, with the date of the games behind his L5.
- Stats that moved 8 or more percentile points get a green ▲ or red ▼ on the radar.
- New window colours that are easier to tell apart: Season grey and dashed, L10 amber, L5 blue with dots.
- Hovering shows a compact card. Clicking the name pins it and the card glides wider to list his six biggest moves, each with Season, L10 and L5 values and a bar showing the change. With reduce motion turned on, it switches instantly.
- The axis detail (rank, league average, percentile) now opens at the bottom right of the pinned card.
- Missing values show a plain hyphen.

## v0.2.7 - 2026-11-07

Small wording fix.

- The small-sample hover now reads `Small sample: 2 games, 6.0 MPG`. It used to say "of 5 team games", but in L5 and L10 that number had become the window size rather than a team game count.

## v0.2.6 - 2026-11-07

L5 and L10 are now each player's own last games, and Per 100 is gone.

- L5 and L10 used nba.com's "last N games" setting, which means the team's last games, so a player who sat out 2 of his team's last 5 got an L5 built from 3 games. They are now his own last 5 and 10 games, however long ago those were, across the table, shading and radar card. The numbers come from nba.com's league-wide game logs and are calculated locally: percentages from totals, USG% weighted by possessions.
- The radar card shows a line like `Last played Oct 12 (3 weeks ago)` when his last game is more than two weeks old, or his team has played 8 or more games since.
- Per 100 is removed. A saved Per 100 setting falls back to Per Game.
- If a game log download fails, the last good numbers stay and the filter bar reads `Couldn't update. Showing data from Nov 3`. Failed downloads wait 5 minutes before trying again, except on Refresh, and a 403 or 429 is never retried.
- A slow response can no longer overwrite the table after you have switched to another window.
- The dropdown now reads Season, L10, L5.

## v0.2.5 - 2026-10-24

New: colour shading on the eFG%, TS% and USG% columns, on Players and on My Team.

- eFG% and TS% cells are shaded in soft pastels from red (poor) through yellow (league average) to green (elite), reaching full colour two standard deviations from the average. Efficient shooters stand out without reading every number.
- USG% uses its own light-to-deeper blue scale, because high usage is a role rather than good or bad. A low-minutes player with deep blue is heavily involved whenever he plays.
- The league average and spread are computed live from nba.com data for the selected window (Season, L10, L5), leaving out small samples so garbage-time lines do not skew them. Per Game, Per 36 and Per 100 do not change these three stats, so the colours stay put when you switch.
- Small samples (under 25% of the team's games, or under 8 minutes a game) are still shaded but get a small dark dot on the USG% cell. Hover it for the details, for example `Small sample: 2 of 12 team games, 6.0 MPG`.
- Early in a season the spread is wide, so most cells sit near yellow for the first week or two. When there is too little data, cells are left unshaded.

## v0.2.4 - 2026-10-24

Fixes stat values landing one column to the left on other managers' team pages.

- On another manager's team page Yahoo adds an "Action" column whose single header spans two cells (the trade and watch icons). HoopRadar matched headers to cells by counting cells, so every overridden stat after it was written one column to the left (A/T values showed under TO, and so on). Headers and cells are now matched by column position, so spanning headers no longer throw the layout off. Your own team page was never affected.
- The Players page re-sort used the same cell counting and would have sorted by the wrong column on a table with a spanning header. Fixed the same way.

## v0.2.3 - 2026-10-15

Fixes the My Team page, which showed nothing at all in the 2026-27 season.

- Yahoo's My Team URL changed shape for 2026-27 (`/nba/<league>/<team>/team` instead of `/nba/<league>/<team>`). HoopRadar did not recognise it, so neither the overlay nor the "switch tab" banner appeared. Both URL shapes now work.
- Yahoo also added a date picker whose prev/next arrows link to the same tab as the Average Stats season sub-tab and sit ahead of it on the page. HoopRadar mistook an arrow for the sub-tab, so it kept showing the banner even on Average Stats > 2026-27 Season, and the banner's switch button followed the arrow's link. It now picks the real sub-tab.
- Until games are played the columns show dashes. That is expected.

## v0.2.2 - 2026-08-19

Packaging fix: updating no longer wipes your settings.

- The zip now unpacks to a folder called `hoopradar` rather than one stamped with the version. Chrome derives an unpacked extension's identity from its folder path, so a fresh folder per release meant Chrome saw an entirely new extension each time: the previous copy stayed loaded alongside it, and the new one started with empty storage, discarding saved settings and the cached Yahoo-to-NBA player mapping. Updating has quietly reset user data on every release until now.
- One last reset with this build, because it lands at a different path than v0.2.1 did. From here on, unzip over the same folder and click reload, and your settings survive.
- If you have several HoopRadar entries in `chrome://extensions` from earlier versions, remove all but this one. Each loaded copy injects its own filter bar and keeps its own stat cache.
- README now says the unzipped folder has to stay put, and documents updating in place. Packaging moved into `npm run package` so releases are built the same way every time.

## v0.2.1 - 2026-08-19

Fixes a caching bug that would have left the extension blank for the whole 2026-27 season.

- The cached nba.com player list could get stuck empty. The season string rolls over in July, months before opening night, and until rosters go live nba.com reports no team for any player, so the list came back empty. An empty list was mistaken for a populated cache and never refetched, which would have left every player unmapped and no stats shown once the season started. Cached lists now expire after 6 hours, and an empty list is never treated as valid.
- Installs already holding a stuck cache repair themselves on the first run after updating. No Refresh click needed.
- Until games are played in October there is still nothing to display. That is expected, since nba.com has no stats for a season that has not started.

## v0.2.0 - 2026-07-15

Renamed from fNBA to HoopRadar. Same tool, same features; this release is the rename itself.

- The extension is now "HoopRadar", shown as just the wordmark in `chrome://extensions` and the extensions menu. The name deliberately drops "NBA" to keep the listing clear of league branding.
- Internal identifiers and storage keys moved to a `hoopradar` prefix (settings, the cached NBA player list, the Yahoo-to-NBA player mapping, and the IndexedDB stat cache).
- Because the storage keys changed, saved settings and the cached player mapping do not carry over. Click Refresh once on a Yahoo page to rebuild the mapping.

## v0.1.0 - 2026-06-02

Spider tooltip gains a click-to-open axis detail popout, plus reliability and loading-feedback improvements.

- New: click an axis on a pinned spider card to see that stat's rank (e.g. 5th of 236), league average, your value, and percentile. The popout follows the active Window and Per Mode, switches windows instantly, and shows a short note when the selected window has no data for the player.
- More reliable stat loading: fNBA now retries nba.com's occasional transient (5xx) errors automatically instead of surfacing them right away.
- The "Loading..." and "Refreshing..." status now pulses so background work is visible.
- README documents first-load caching behavior and nba.com flakiness.

## v0.0.13 - 2026-06-01

- Fixed the spider tooltip triggering when hovering the news icon next to a player name. Yahoo renders two anchors per player that share the same id; the tooltip now only opens on the name link, leaving Yahoo's news popup alone.

## v0.0.12 - 2026-05-18

My Team page now defers to Yahoo's live game-day numbers and only overlays nba.com data on Average Stats > current season.

- New banner on every My Team sub-tab other than Average Stats > current season, with a one-click switch button.
- All stat-tab clicks on the My Team page now do a full page reload so the extension always picks up the new state cleanly. Outside the stat-tab nav (player anchors, etc.) Yahoo's behavior is unchanged.
- Season string is dynamic; rolls forward automatically each July.

## v0.0.11 - 2026-05-18

Four post-release fixes against v0.0.10's spider tooltip:

- Pinned card stays open while you change the per-mode dropdown (the filter bar is now a safe area for the dismissal logic).
- USG% in the tooltip multiplies by 100 to match the conventional 0-100 scale of the injected USG% column.
- "No NBA mapping. Fix in Options." softened to "No NBA mapping for this player yet." while the Options page is still future work.
- Refresh button now also invalidates the cached NBA player list, and the `ROSTERSTATUS === 1` filter is dropped, so injured / two-way / G-League players can map without waiting for season rollover.

## v0.0.10 - 2026-05-18

Spider tooltip ships. Hover any player name on My Team or Players for a 300 ms preview, click to pin. Three overlapping polygons (Season gray, L10 teal, L5 gold) on 9 axes (3PM, PTS, REB, AST, STL, BLK, TO inverted, TS%, USG%) on league-percentile scale, with raw values stacked next to each axis.

States: loading, ready, no mapping, fetch failed. Dismiss with ESC, the X button, clicking outside, or pinning a different player. Per-mode changes refresh the polygons in place.

New SW message `getSpiderData` lazily fetches all three windows at the current per-mode and caches league percentiles. Pure SVG renderer with no chart library dependency.

Plan: `docs/superpowers/plans/2026-05-17-spider-tooltip-plan.md`. Spec: `docs/superpowers/specs/2026-05-17-spider-tooltip-design.md`.

## v0.0.9 - 2026-05-17

Filter bar wordmark recoloured from the original purple to brand blue moon (`#2D4A5B`).

## v0.0.8 - 2026-05-17

Primary logo and brand color land. The mark is a top-down view of a 3-point arc with a ball at the apex plus a hoop and backboard at the bottom. Primary colorway is a deep blue radial gradient (`#4A6E84 -> #2D4A5B -> #1F3645`). Three alternates ship in `docs/logo-samples/`: black gradient, mint gradient, and a flat white tile. New `npm run icons` script rasterizes any SVG colorway to PNG at 16/32/48/128.

## v0.0.7 - 2026-05-16

Demoted the "no stats table found" log from `warn` to `debug` so it stops surfacing in the `chrome://extensions` Errors panel on pages where fNBA does not inject anything.

## v0.0.6 - 2026-05-16

Yahoo's combined `FGM/A` and the derived `A/T` cell now update with filter-aware values. Added `CompoundColumnDef` (made + attempted + separator + Yahoo header label) and `DerivedColumnDef` (numerator / denominator) and route both alongside `BASE_OVERRIDE_COLUMNS` in the renderer.

Also fixes a quietly wrong merge: nba.com's `MeasureType=Advanced` returns season totals for counting stats regardless of the requested PerMode. Reversed the merge order in `mergeStats.ts` so Base wins on overlap, and locked in with four unit tests.

FTM and FTA shipped as separate columns and FT% is now derived from the displayed FTM/FTA so the three numbers visually agree at any PerMode.

## v0.0.5 - 2026-05-16

Smoke-driven fixes from the first live-Yahoo session. Includes the URL pattern fix for My Team's numeric team-id (`/nba/<leagueId>/<numericTeamId>`).

## v0.0.4 - 2026-05-16

My Team page support. Two-pass `ensureTableFits` algorithm: collect ancestor widths first, then mutate, so Yahoo's flex/grid containers do not reflow mid-walk. Lowered the narrowing-point threshold from 1.2x to 1.05x so My Team's `.RailResponsive`/`.Rail` ratio of 1.16 is caught.

## v0.0.3 - 2026-05-16

Viewport-scaled breathing room around the stats table. Padding at the narrowing-point ancestor: `min(200px, 8vw)` on the left, `min(250px, 10vw)` on the right. Cap at 2400 px on ultra-wide monitors.

## v0.0.2 - 2026-05-15

Content overlay lands on the Players page. Filter bar mounts above the stats table with Window / Per-mode / Refresh / status. Three new columns (eFG%, TS%, USG%). Yahoo's traditional stats (PTS, REB, AST, ST, BLK, 3PTM, FG%, FT%, TO) override with filter-aware values from nba.com. Sort direction preserved across filter changes.

## v0.0.1 - 2026-05-15

Foundation. MV3 service worker with header-spoofing via `declarativeNetRequest`, throttled queue, IndexedDB cache, and Yahoo-to-NBA player ID mapping. Typed message router. No UI yet; verifiable from the SW DevTools console via `fnba.*` debug handles.
