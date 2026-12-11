# Matchup forecast - design

Date: 2026-12-10
Status: approved 2026-12-10
Scope note: Matchup pages are on the deferred list in `CLAUDE.md`. This spec brings the Matchups page into scope for one feature, the forecast; `CLAUDE.md`'s scope section is updated as part of the build.

## Intent

In a head-to-head categories league, the week is decided by who wins more categories. Mid-week, a GM wants to know: which categories are safe, which are lost, which are still in play, and how likely am I to win the week? Yahoo shows current totals and games remaining, but no odds.

The matchup forecast answers that on Yahoo's Matchups page: for every scoring category, your chance to win it, and for the week, your chance to win, draw or lose. Swing categories tell the GM where a streamer or lineup move could still change the result.

The owner was explicit that games left must be **per player**: two remaining Cade Cunningham games are worth far more than two Aaron Wiggins games, so multiplying a team's "20 Remaining" by an average is not acceptable.

## Goals

- On the Matchups page, a compact HoopRadar panel above Yahoo's team totals table (approved mockup, 2026-12-10: "B compact, no footer, taller chips"):
  - **Left, dark plate:** `HoopRadar · Week <N> forecast · L10` over the headline `Win <p>%`.
  - **Right, framed box:** a Win / Draw / Lose bar with the legend `Win <p>%`, `Draw <p>%`, `Lose <p>%`, and on the right `Most likely <a>-<b> (<p>%)` (with ties, `<a>-<b>-<c>`).
  - **Below, one chip per scoring category,** in Yahoo's column order: the category label over your win chance in %. Green when 80% or more (safe), red when 20% or less (lost), amber between (swing).
  - No footer. Hovering the headline shows `Each player's L10 games replayed 10,000 times · <your games left> vs <their games left> games left`.
- Odds come from simulating the rest of the week (approach A below), using each player's own last 10 games.
- The week result follows the owner's league: each category is won, lost or tied; you **win the week** with more categories won than lost, **draw** when equal, **lose** otherwise.

## Non-goals

- Form badges and the radar card on the Matchups page (owner: skip for now).
- A matchup share card.
- Lineup advice ("start X instead of Y"), streamer suggestions, or a "best possible lineup" ceiling.
- Leagues scored by points, or rotisserie.
- Any change to the Players or My Team pages.

## Anti-goals (failure even if it technically works)

- Team-level shortcuts: odds computed from a team's games-left total times an average.
- Odds that look precise but are silently wrong: if the inputs are known to be incomplete (an unsupported scoring category, unmapped players, games-left disagreeing with Yahoo), the panel must say so.
- New nba.com **stats** requests. The game logs HoopRadar already downloads must be reused.
- A panel that breaks or hides Yahoo's own table.

## Approaches (decided with the owner)

**How the odds are computed.**
- **A. Replay real games (picked).** For each remaining game of each counted player, draw one of his last 10 actual games at random; add everything to the current totals; decide each category; repeat 10,000 times. Your win chance per category, and the Win / Draw / Lose split, are the shares of simulated weeks. Keeps real correlations (a bad shooting night lowers FG% and PTS together) and computes percentages from makes and attempts.
- B. Normal-curve maths from per-stat averages and spreads: instant, but poor for FG%, FT%, A/T and ties, and treats stats as independent.
- C. A rule-of-thumb % from the gap in projected totals: simplest, but the % is invented.

**Which games are replayed.** Owner picked **L10** (each player's own last 10 games) over L15 and the whole season: it matches the L10 users see elsewhere in HoopRadar. L5 was rejected as too small a pool; the filter bar's window does not change the forecast.

**Where it appears.** Owner picked a HoopRadar panel above Yahoo's table (B) over a row inside Yahoo's table (A), then asked for it smaller: the compact version with no footer and taller chips.

## Behaviour

### The page

- URL: Yahoo's Matchups page for the league (`/nba/<leagueId>/matchup?...`, exact pattern to be confirmed from the live page; the owner's screenshot shows the Totals view with a week picker and a day strip).
- Odds are from the point of view of the left team on the page (the user's team on their own matchup). *(my call)*
- Show the panel for the current and future matchup weeks. Hide it for a finished week (no games left on either side). *(my call)*
- Read from Yahoo's page, never from Yahoo's servers: both team names, the matchup week's date range (from the day strip), each team's `Remaining` count, the team totals table (category headers and both rows), and both rosters (player, position slot, injury badge).

### Categories

> **Amendment (2026-12-10, owner's decisions):**
> - **Supported categories** are every Yahoo category the nba.com Base game logs can compute, matched by the full name Yahoo puts in each column header's `title` (e.g. "Field Goal Percentage"): Games Played, Minutes Played, Field Goals Attempted / Made / Percentage, Free Throws Attempted / Made / Percentage, 3-point Shots Attempted / Made / Percentage, Points Scored, Offensive / Defensive / Total Rebounds, Assists, Steals, Blocked Shots, Turnovers, Assist/Turnover Ratio, Personal Fouls, Times Fouled Out (6 fouls in a game), Double-Doubles, Triple-Doubles. **Unsupported:** Games Started, Technical Fouls, Ejections, Flagrant Fouls.
> - **Live tab:** Yahoo's Live view (`/matchup` without a date) shows only today's games in its totals table. There the content script loads the Totals view (the page's own "Totals" link, same Yahoo origin) in the background and forecasts from it, placing the panel on the Live page. Single-day tabs show no panel.
> - **Superseded (2026-12-11):** Yahoo redesigned the Live view, and since the panel doesn't update live, the owner chose the Totals view only. Live shows no panel, and nothing is loaded in the background.

- Scoring categories are the totals table's columns minus those Yahoo marks with `*` (non-scoring, e.g. `FGM/A*`, `FTA*`). In the owner's league: FG%, FTM, FT%, 3PTM, PTS, REB, AST, ST, BLK, TO, A/T.
- Supported categories (computable from nba.com Base game logs): FGM, FGA, FG%, FTM, FTA, FT%, 3PTM, PTS, REB, AST, ST, BLK, TO, A/T. Lower wins for TO; percentages and A/T come from summed makes, attempts, assists and turnovers, never from averaged percentages.
- If a scoring category is not supported (e.g. double-doubles), its chip shows `-`, and the Win / Draw / Lose numbers are replaced by `Week odds unavailable: <category> not supported` since the week cannot be decided without it. *(my call)*
- Ties within a category: equal values at Yahoo's displayed precision (three decimals for percentages and A/T, whole numbers for counts) count as a tie. *(my call)*

### Current totals

- Taken from Yahoo's team totals rows. Percentages need makes and attempts: use the `FGM/A` column and the `FTM` plus `FTA` columns when shown. If a percentage category's makes and attempts are not on the page, sum them from the player rows. *(my call; the builder confirms what the page exposes)*

### Who plays, and how many games

> **Amendment (2026-12-10, owner's decision after the first live check):** bench players count. Some GMs keep players on the bench until the last minute to defeat tools like this, so every rostered player except IL, IL+ and removed (`--`) players is a candidate, still excluding Out (`O`) and players missing for weeks. On each remaining day, the candidates with a game fill that team's active slots by position eligibility (PG, SG, G = PG or SG, SF, PF, F = SF or PF, C, Util = anyone), best first by L10 minutes per game; anyone left over is benched that day. A player's games left are the days he is placed. The games-left check against Yahoo's `Remaining` uses Yahoo's own rule (every rostered player except IL, IL+ and removed, Out players included), so it only flags a real schedule disagreement. The schedule now comes from the stats endpoint (`scheduleleaguev2`), not the CDN: a new host permission would disable the extension for existing users on update.

- Counted players: those in an active position slot on each roster. Bench (`BN`), injured slots (`IL`, `IL+`) and removed players (position shown as `--`) get no future games; removed players' earlier stats are already in Yahoo's totals. *(my call, checked by the next point)*
- Players with Yahoo's **O** (out) badge, and players whose last game is more than 14 days ago (the existing "old" last-played rule), get no future games. Day-to-day and questionable players count. *(my call)*
- Games left per counted player: his NBA team's games within the matchup week's dates that have not tipped off yet, from the NBA schedule.
- **Checksum:** for each team, the sum of games left over all its rostered players (with the counting rule above) is compared with Yahoo's `Remaining`. A mismatch shows a small note under the chips, `Games left: ours 19, Yahoo 20`, rather than hiding it. The first build task confirms which rule matches Yahoo's count on a live page.

### Player data

- Yahoo players are matched to nba.com ids with the existing season mapping. Players on the Matchups page who are not yet mapped (for example, the opponent's players the user never saw on the Players page) are sent through the existing `bootstrapPlayers` flow first.
- Each player's last 10 games come from the league-wide `playergamelogs` download HoopRadar already makes for L5 and L10. Today those games are summed and discarded; the store must also keep each player's last 10 games with the counting fields needed above (FGM, FGA, FTM, FTA, FG3M, PTS, REB, AST, STL, BLK, TOV), small enough for `chrome.storage` (about 500 players x 10 games).
- A counted player with games left but no games in his log (unmapped, or no games yet this season) is left out of the simulation, and a note says `<n> players without data not counted`. *(my call)*

### The schedule

> **Amendment (2026-12-10, owner's decision):** a check found `cdn.nba.com`'s schedule file returns 403 "Access Denied" to both curl and a normal browser tab. The plan tries it first from the extension with nba.com-style headers (option A). If that also fails, the schedule comes from the stats site's `scheduleleaguev2` endpoint through the existing request path (option B): one extra small stats request per day, accepted by the owner as the fallback. Reading Yahoo's day tabs (option C) was rejected as the most fragile.

- One new request: nba.com's season schedule (`scheduleLeagueV2.json` on nba.com's CDN), fetched by the service worker, cached for 24 hours so postponements are picked up. *(Source to be verified in the first build task: it must load from the extension without the stats API's bot blocking. If it does not, fall back to reading each day's tab on the Matchups page and say so in the plan.)*

### The simulation

- 10,000 simulated weeks. For each, every counted player plays each of his remaining games as a random draw (with replacement) from his last 10 games; draws are added to the current totals; each category is decided; the week is scored.
- Outputs: per category, your win share (ties count as not won); for the week, Win / Draw / Lose shares and the most frequent category score.
- Deterministic per page view: the random generator is seeded from the matchup and the date, so re-renders do not jitter. *(my call)*
- Must finish fast enough not to block the page (a target of under 1 second on a typical laptop). Builder chooses content script or service worker.

### Failure states

- No schedule, no game logs (nba.com blocked or down), or the page cannot be read: the panel shows one plain line, `Forecast unavailable: <reason>`, and Yahoo's page is untouched.
- Saved data older than a refresh: reuse the existing stale rule and add `Couldn't update. Showing data from <date>` to the plate.

## Constraints

- Follow `CLAUDE.md`: TDD for every logic module (page reading, category rules, games-left counting, the simulation with a seeded generator, the week scoring), strict TypeScript, `.js` imports, small single-purpose files, plain DOM plus shadow DOM, href-based selection on Yahoo (classes change).
- Reuse the radar card's look (Sage slab, dark plate, Barlow fonts via `ensureRadarFonts`, verdict colours: green `#2f7d46` on `#dcefe0`, red `#b8473d` on `#f6dedb`, amber `#8a6a12` on `#f7ecc9`).
- No new runtime dependencies. One new host request (the schedule CDN); add its host to `host_permissions` only if needed, and note it in the plan.
- No em or en dashes in files, commits or docs. Commit as `ccc1236 <145925203+ccc1236@users.noreply.github.com>`.

## Testing

- Unit tests for every logic module, with a saved Matchups page fixture (captured from the owner's league with names left as Yahoo shows them; it is a local test file, not published content).
- Simulation tests with a fixed seed: a category one side cannot lose reads 100%; identical teams read close to 50%; ties scored as the league scores them; a team with no games left keeps its current totals.
- `docs/SMOKE.md`: a Matchups section checking the panel against the live page mid-week (games-left checksum, a category the user is clearly winning reads high, the hover text, a finished week hides the panel).

## Left to the builder

- Exact Matchups page selectors (from a live fixture), and how team, roster and totals rows are found by href and structure rather than class names.
- Where the simulation runs, and the data shapes for the per-player last 10 games and the schedule cache.
- The seeded random generator.
- Exact spacing, matching the approved mockup.

## Calls made in this doc (for the owner to check)

1. Hide the panel for finished weeks; show it for current and future weeks.
2. An unsupported scoring category blanks the week odds with a reason.
3. Category ties at Yahoo's displayed precision.
4. Percentages from the page's makes and attempts, or summed from player rows if needed.
5. Active slots count; bench, IL, removed and **O** players do not; players out more than 14 days do not.
6. Games-left mismatch with Yahoo is shown as a note, not hidden.
7. Players without data are left out, with a note.
8. Schedule cached 24 hours; fallback to Yahoo's day tabs if nba.com's CDN blocks it.
9. Seeded simulation so numbers do not jitter.
10. Failure shows `Forecast unavailable: <reason>`.
11. Odds are from the left team's point of view (the first team on the page). On your own matchup that is you; on another league matchup it is that page's left team. *(my call)*
