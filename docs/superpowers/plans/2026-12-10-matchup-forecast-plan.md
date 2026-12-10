# Matchup Forecast Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On Yahoo's Matchups page, a compact panel with your chance to win each scoring category and your Win / Draw / Lose chances for the week.

**Architecture:** The content script reads the Matchups page (dates, categories, totals, rosters). The service worker returns, per Yahoo player, his games left this matchup week (from a cached NBA schedule) and his last 10 games (kept from the existing game-log download). The content script runs a seeded 10,000-week simulation and renders the panel above Yahoo's totals table.

**Tech Stack:** TypeScript strict, Vitest + jsdom, Chrome MV3 service worker, declarativeNetRequest, shadow DOM.

**Spec:** `docs/superpowers/specs/2026-12-10-matchup-forecast-design.md` (read its two amendment notes; the schedule source is decided in Task 1)

## Global Constraints

- Panel copy: plate sub `HoopRadar · Week <N> forecast · L10`, headline `Win <p>%`; legend `Win <p>%`, `Draw <p>%`, `Lose <p>%`; right side `Most likely <a>-<b> (<p>%)`, or `<a>-<b>-<c>` when the most likely score has ties.
- Headline hover text: `Each player's L10 games replayed 10,000 times · <mine> vs <theirs> games left`.
- Chip colours: 80% or more green `#2f7d46` on `#dcefe0`; 20% or less red `#b8473d` on `#f6dedb`; otherwise amber `#8a6a12` on `#f7ecc9`. Chips in Yahoo's column order, category label over the %.
- Notes under the chips when they apply: `Games left: ours <n>, Yahoo <m>` (per team that differs), `<n> players without data not counted`. Failure: `Forecast unavailable: <reason>`. Unsupported scoring category: chip `-` and `Week odds unavailable: <label> not supported` in place of the Win / Draw / Lose numbers.
- 10,000 runs; each remaining game is a uniform draw with replacement from the player's last 10 games; L10 regardless of the filter bar.
- Week: left team wins with more categories won than lost, draws when equal. Category ties at displayed precision: 3 decimals for percentages and A/T, whole numbers for counts. TO: lower wins.
- Counted players: active slots only (not `BN`, `IL`, `IL+`, `--`); not Yahoo status `O`; not last-played "old" (more than 14 days). Games left: the player's NBA team's games in the matchup week's dates whose tip-off is after now.
- Panel hidden when neither side has games left.
- Seed: a 32-bit hash of `<leagueId>:<week>:<yyyy-mm-dd of now>`.
- No new runtime dependencies. No em or en dashes in files, commits or docs. Commit as `ccc1236 <145925203+ccc1236@users.noreply.github.com>`.
- Before each commit: `npm run typecheck`, `npm test`, `npm run build`, all green.

**Plan decisions (builder calls the spec left open):**
- Spec call 4 said percentages could be summed from player rows when the totals row lacks makes and attempts. The owner's page shows player FG% but not makes and attempts, so that fallback is impossible: a percentage category whose makes and attempts are not in the totals row is treated as unsupported.
- A player's NBA team for the schedule is the team in his most recent game log (nba.com tricode), not Yahoo's abbreviation, so trades and abbreviation differences cannot break the lookup.
- Test fixtures from the owner's league are committed to a public repo, so fantasy team names are replaced with `Team A` and `Team B` before committing. Player names are public NBA names and stay.

**Amendment (2026-12-10, after Task 3, owner's decisions; spec amended to match):**
- Task 4 widens Task 2's `GAME_FIELDS` to add `FG3A`, `OREB`, `DREB`, `PF`, `DD2`, `TD3`, `MIN`, and the store's saved games carry the field list so older saved lines download once.
- Task 3's categories gain `title` (the header's full name); Task 4's rules key on it. Supported titles: the 24 in the spec amendment.
- Task 8: on the Live view, fetch the page's own Totals link and read it with `DOMParser`; panel shows on Live and Totals, never on single-day tabs.

**Amendment 2 (2026-12-10, after the final review and first live check; spec amended):** schedule from `stats.nba.com/stats/scheduleleaguev2` through the stats throttle (CDN rule and host permission removed). Bench players count, with a per-day slot fill by position (`src/shared/matchupLineup.ts`); the service returns each player's remaining game dates; the page reads each roster's active slots and each player's positions; the Remaining check uses Yahoo's rule.

## Review Focus

1. Opponent players never seen on the Players page are unmapped: they must be bootstrapped before the forecast, not silently dropped (Task 7 test).
2. A player traded mid-season: games left come from his current NBA team (Task 2 and Task 5 tests).
3. Today's games: one already tipped off must not count again, one later today must count (Task 5 test).
4. A category neither side can move (no games left) reads 100% or 0% from current totals, and a dead-level category with no games left reads as a tie, not a win (Task 6 test).
5. A future week with no games played yet (all totals zero) still forecasts from games left (Task 6 test).

---

### Task 1: Schedule source and schedule store

**Files:**
- Create: `src/background/nbaSchedule.ts`, `test/unit/nbaSchedule.test.ts`, `test/fixtures/nba/schedule-sample.json`
- Modify: `rules/nba-headers.json`, `manifest.json` (option A only), `src/background/index.ts` (debug handle and store wiring)

**Interfaces:**
- Produces:
  - `export interface ScheduledGame { gameId: string; tipoffMs: number; home: string; away: string }` (tricodes)
  - `export function parseSchedule(json: unknown): ScheduledGame[]` (shape `leagueSchedule.gameDates[].games[]` with `gameId`, `gameDateTimeUTC`, `homeTeam.teamTricode`, `awayTeam.teamTricode`; both candidate sources use it)
  - `export function createScheduleStore(deps: { cache; fetchJson: (url: string) => Promise<unknown>; url: string; now?: () => number }): { getGames(season: string): Promise<ScheduledGame[]> }`, cached under `sched:v1:<season>` for 24 hours, falling back to the saved copy if a refresh fails.
  - `export const SCHEDULE_URL: string`, set by Step 2's result.

- [ ] **Step 1: Spike the CDN from the extension (needs the owner).** Add a second DNR rule to `rules/nba-headers.json` for `||cdn.nba.com/` with the same `Referer`, `Origin`, `Accept`, `Accept-Language`, `User-Agent` sets and the same `Sec-Fetch-*` / `sec-ch-ua*` removals (no `x-nba-stats-*`). Add `https://cdn.nba.com/*` to `host_permissions`. Add a debug handle `hoopradar.scheduleProbe()` that fetches `https://cdn.nba.com/static/json/staticData/scheduleLeagueV2.json` and returns `{ status, gameDates: json.leagueSchedule?.gameDates?.length }`. Build; ask the owner to reload the extension and run `await hoopradar.scheduleProbe()` in the service worker console.
- [ ] **Step 2: Decide.** If status is 200 with game dates: `SCHEDULE_URL` is the CDN URL (option A). Otherwise remove the CDN rule and host permission and use `https://stats.nba.com/stats/scheduleleaguev2?LeagueID=00&Season=<season>` through the existing throttled stats path (option B). Ledger the result. Ask the owner to save a few game dates of the real response (from the probe) as `test/fixtures/nba/schedule-sample.json`, trimmed to about 3 dates, so the parser is tested against the real shape.
- [ ] **Step 3: Write the failing tests**

```ts
it("parses games with UTC tip-off and tricodes", () => {
  const games = parseSchedule(sample);
  expect(games.length).toBeGreaterThan(0);
  expect(games[0]).toEqual({ gameId: expect.any(String), tipoffMs: expect.any(Number), home: expect.stringMatching(/^[A-Z]{3}$/), away: expect.stringMatching(/^[A-Z]{3}$/) });
});
it("ignores a malformed response instead of throwing", () => {
  expect(parseSchedule({})).toEqual([]);
  expect(parseSchedule({ leagueSchedule: { gameDates: [{ games: [{ gameId: "1" }] }] } })).toEqual([]);
});
it("refetches after 24 hours and keeps the saved copy if the refresh fails", async () => { /* fake cache + clock */ });
```

- [ ] **Step 4: Run to verify failure** `npx vitest run test/unit/nbaSchedule.test.ts`, expected FAIL, module not found.
- [ ] **Step 5: Implement** `parseSchedule`, `createScheduleStore`, wire one store instance in `src/background/index.ts`; remove `scheduleProbe` unless the owner wants to keep it.
- [ ] **Step 6: Run to verify pass**, then the full chain.
- [ ] **Step 7: Commit** `feat(matchup): NBA schedule store`

---

### Task 2: Keep each player's last 10 games

**Files:**
- Modify: `src/background/ownWindowsStore.ts`, `src/background/ownWindows.ts`
- Test: `test/unit/ownWindowsStore.test.ts`, `test/unit/ownWindows.test.ts`

**Interfaces:**
- Produces:
  - `src/shared/matchup.ts`: `export const GAME_FIELDS = ["FGM", "FGA", "FTM", "FTA", "FG3M", "PTS", "REB", "AST", "STL", "BLK", "TOV"] as const;` and `export type GameLine = number[]` (values in `GAME_FIELDS` order, nulls as 0).
  - `ownWindows.ts`: `export function buildLastGames(games: PlayerGame[], n: number): Record<number, { team: string; games: GameLine[] }>` (newest first; `team` from the newest game).
  - `OwnWindowsStore.getLastGames(season: string, nbaIds: number[]): Promise<{ players: Record<number, { team: string; games: GameLine[] }>; staleSince: number | null }>`; `Saved` gains `last10`. A saved entry without `last10` counts as not fresh, so the next read downloads once.

- [ ] **Step 1: Write the failing tests**

```ts
it("keeps each player's last 10 games newest first, in GAME_FIELDS order", () => {
  const out = buildLastGames(twelveGamesFor(203999), 10);
  expect(out[203999]!.games.length).toBe(10);
  expect(out[203999]!.games[0]).toEqual([9, 18, 4, 5, 2, 24, 11, 8, 1, 1, 3]); // newest game's line
});
it("takes the team from the newest game, so a traded player follows his new team", () => {
  expect(buildLastGames(gamesTradedFromSACtoMIN(), 10)[1]!.team).toBe("MIN");
});
it("an old saved entry without last10 triggers one download", async () => { /* fetchLogs called once */ });
it("getLastGames returns only the asked players and the stale date", async () => {});
```

- [ ] **Step 2: Run to verify failure.**
- [ ] **Step 3: Implement**; the existing L5/L10 rows must not change (existing tests stay green).
- [ ] **Step 4: Run to verify pass**, then the full chain.
- [ ] **Step 5: Commit** `feat(matchup): keep each player's last 10 games`

---

### Task 3: Read the Matchups page

**Files:**
- Create: `src/content/matchupPage.ts`, `test/unit/matchupPage.test.ts`, `test/fixtures/yahoo/matchup.html`
- Modify: `src/content/pageDetect.ts`, `test/unit/pageDetect.test.ts`, `vite.config.ts` (jsdom glob)

**Interfaces:**
- Produces:
  - `PageKind` gains `"matchup"`; `detectPage` recognises the Matchups URL.
  - `export interface MatchupPlayer { yahooId: string; name: string; yahooTeam: string; slot: string; status: string | null }`
  - `export interface MatchupTeam { name: string; remaining: number | null; totals: Record<string, string>; players: MatchupPlayer[] }`
  - `export interface MatchupPage { week: number; start: string; end: string; categories: { label: string; scoring: boolean }[]; teams: [MatchupTeam, MatchupTeam]; totalsTable: HTMLTableElement }` (dates `yyyy-mm-dd`, labels with `*` stripped, `scoring` false where Yahoo marked `*`)
  - `export function readMatchupPage(doc: Document, now?: Date): MatchupPage | null`

- [ ] **Step 1: Get the page (needs the owner).** Ask the owner for the Matchups page URL and to save the page (Ctrl+S, "Webpage, HTML only") during a live week. Replace both fantasy team names with `Team A` and `Team B` (Plan decisions), then save as `test/fixtures/yahoo/matchup.html`. Find selectors by href and structure, never class names (`CLAUDE.md`).
- [ ] **Step 2: Write the failing tests** (values from the owner's Week 7 screenshot; adjust to whatever the saved fixture shows)

```ts
it("detects the Matchups page", () => { expect(detectPage(MATCHUP_URL).kind).toBe("matchup"); });
it("reads the week and its dates from the day strip", () => {
  expect(page.week).toBe(7); expect(page.start).toBe("2026-11-30"); expect(page.end).toBe("2026-12-13");
});
it("reads categories in order and marks non-scoring ones", () => {
  expect(page.categories.map((c) => c.label)).toEqual(["FGM/A", "FG%", "FTM", "FTA", "FT%", "3PTM", "PTS", "REB", "AST", "ST", "BLK", "TO", "A/T"]);
  expect(page.categories.filter((c) => !c.scoring).map((c) => c.label)).toEqual(["FGM/A", "FTA"]);
});
it("reads both teams' remaining games and totals", () => {
  expect(page.teams[0].remaining).toBe(20); expect(page.teams[1].remaining).toBe(21);
  expect(page.teams[0].totals["FGM/A"]).toBe("273/534"); expect(page.teams[1].totals["TO"]).toBe("51");
});
it("reads each roster with slot and status", () => {
  const cade = page.teams[0].players.find((p) => p.name === "Cade Cunningham")!;
  expect(cade).toMatchObject({ slot: "PG", status: "O", yahooTeam: "DET" });
  expect(page.teams[1].players.some((p) => p.slot === "--")).toBe(true);
});
it("returns null on a page without a totals table", () => { /* empty document */ });
```

- [ ] **Step 3: Run to verify failure.**
- [ ] **Step 4: Implement** `readMatchupPage` and the `pageDetect` change.
- [ ] **Step 5: Run to verify pass**, then the full chain.
- [ ] **Step 6: Commit** `feat(matchup): read Yahoo's Matchups page`

---

### Task 4: Category rules

**Files:**
- Create: `src/shared/matchupCategories.ts`, `test/unit/matchupCategories.test.ts`

**Interfaces:**
- Consumes: `GAME_FIELDS` (Task 2).
- Produces:
  - `export type Totals = Record<(typeof GAME_FIELDS)[number], number>`
  - `export function categoryValue(label: string, t: Totals): number | null` (labels: `FGM`, `FGA`, `FG%`, `FTM`, `FTA`, `FT%`, `3PTM`, `PTS`, `REB`, `AST`, `ST`, `BLK`, `TO`, `A/T`; `null` for an unknown label or a zero denominator)
  - `export function isSupported(label: string): boolean`
  - `export function decide(label: string, mine: Totals, theirs: Totals): "W" | "L" | "T"` (rounding per Global Constraints; TO lower wins; both null is a tie, one null loses)
  - `export function totalsFromPage(totals: Record<string, string>): { totals: Totals; missing: string[] }` (`FGM/A` "273/534" fills FGM and FGA; `FTM` and `FTA` fill free throws; `3PTM` to FG3M; `ST` to STL; `TO` to TOV; `missing` lists fields no column provided)

- [ ] **Step 1: Write the failing tests**

```ts
it("percentages and A/T come from summed makes, attempts, assists and turnovers", () => {
  expect(categoryValue("FG%", t({ FGM: 273, FGA: 534 }))).toBeCloseTo(0.5112, 4);
  expect(categoryValue("A/T", t({ AST: 157, TOV: 57 }))).toBeCloseTo(2.754, 3);
});
it("TO is won by the lower total", () => { expect(decide("TO", t({ TOV: 51 }), t({ TOV: 57 }))).toBe("W"); });
it("ties at displayed precision", () => {
  expect(decide("FG%", t({ FGM: 5111, FGA: 10000 }), t({ FGM: 5109, FGA: 10000 }))).toBe("W");
  expect(decide("FG%", t({ FGM: 51114, FGA: 100000 }), t({ FGM: 51108, FGA: 100000 }))).toBe("T"); // .511 vs .511
  expect(decide("PTS", t({ PTS: 500 }), t({ PTS: 500 }))).toBe("T");
});
it("reads Yahoo's totals row", () => {
  const { totals, missing } = totalsFromPage({ "FGM/A": "273/534", "FG%": ".511", FTM: "100", FTA: "137", "3PTM": "50", PTS: "696", REB: "182", AST: "157", ST: "30", BLK: "23", TO: "57" });
  expect(totals).toMatchObject({ FGM: 273, FGA: 534, FTM: 100, FTA: 137, FG3M: 50, PTS: 696, STL: 30, TOV: 57 });
  expect(missing).toEqual([]);
});
it("double-doubles are not supported", () => { expect(isSupported("DD")).toBe(false); });
```

- [ ] **Step 2: Run to verify failure.** - [ ] **Step 3: Implement.** - [ ] **Step 4: Run to verify pass.**
- [ ] **Step 5: Commit** `feat(matchup): category rules`

---

### Task 5: Who plays and how many games

**Files:**
- Create: `src/shared/matchupGames.ts`, `test/unit/matchupGames.test.ts`

**Interfaces:**
- Consumes: `ScheduledGame` (Task 1; move the type to `src/shared/matchup.ts` so the content side can import it), `MatchupPlayer` (Task 3).
- Produces:
  - `export function gamesLeft(games: ScheduledGame[], team: string, start: string, end: string, nowMs: number): number` (dates in US Eastern, the NBA's game-date zone; counts games with `tipoffMs > nowMs`)
  - `export function counts(p: MatchupPlayer, lastPlayedOld: boolean): boolean`
  - `export function checksumNote(teamName: string, ours: number, yahoo: number | null): string | null` (`Games left: ours <n>, Yahoo <m>` when they differ and Yahoo's number is known)

- [ ] **Step 1: Write the failing tests**

```ts
it("counts a team's games inside the week that have not tipped off", () => {
  expect(gamesLeft(sched, "DET", "2026-11-30", "2026-12-13", Date.parse("2026-12-10T12:00:00Z"))).toBe(2);
});
it("today's game already started does not count; tonight's later game does", () => {});
it("active slots count; bench, IL, IL+, removed and O do not; old last-played does not", () => {
  expect(counts(p({ slot: "PG" }), false)).toBe(true);
  for (const slot of ["BN", "IL", "IL+", "--"]) expect(counts(p({ slot }), false)).toBe(false);
  expect(counts(p({ slot: "PG", status: "O" }), false)).toBe(false);
  expect(counts(p({ slot: "PG", status: "GTD" }), false)).toBe(true);
  expect(counts(p({ slot: "PG" }), true)).toBe(false);
});
it("checksum note only when the counts differ", () => {
  expect(checksumNote("Team A", 20, 20)).toBeNull();
  expect(checksumNote("Team A", 19, 20)).toBe("Games left: ours 19, Yahoo 20");
});
```

- [ ] **Step 2: Run to verify failure.** - [ ] **Step 3: Implement.** - [ ] **Step 4: Run to verify pass.**
- [ ] **Step 5: Commit** `feat(matchup): games left and counted players`

---

### Task 6: The simulation

**Files:**
- Create: `src/shared/matchupSim.ts`, `test/unit/matchupSim.test.ts`

**Interfaces:**
- Consumes: Task 4 (`Totals`, `decide`, `isSupported`), `GameLine` (Task 2).
- Produces:
  - `export interface SimSide { totals: Totals; players: { games: GameLine[]; gamesLeft: number }[] }`
  - `export interface SimResult { categories: { label: string; win: number; tie: number; loss: number }[]; week: { win: number; draw: number; loss: number } | null; mostLikely: { w: number; l: number; t: number; share: number } | null }` (shares 0 to 1; `week` and `mostLikely` null when any category is unsupported)
  - `export function simulateMatchup(labels: string[], mine: SimSide, theirs: SimSide, opts?: { runs?: number; seed?: number }): SimResult` (defaults 10,000 runs, seed 1)
  - `export function seedFrom(text: string): number` (any stable 32-bit string hash) and a small seeded generator (mulberry32 or similar) inside the module

- [ ] **Step 1: Write the failing tests**

```ts
it("is deterministic for a seed", () => { expect(simulateMatchup(L, a, b, { seed: 7 })).toEqual(simulateMatchup(L, a, b, { seed: 7 })); });
it("a category nobody can move is decided by current totals", () => {
  const r = simulateMatchup(["PTS"], side({ PTS: 700 }, []), side({ PTS: 500 }, []));
  expect(r.categories[0]).toEqual({ label: "PTS", win: 1, tie: 0, loss: 0 });
});
it("level totals with no games left are a tie, not a win", () => {
  expect(simulateMatchup(["PTS"], side({ PTS: 500 }, []), side({ PTS: 500 }, [])).categories[0]!.tie).toBe(1);
});
it("identical teams are close to even", () => {
  const r = simulateMatchup(["PTS", "REB", "AST"], same(), same(), { runs: 10000, seed: 3 });
  expect(r.week!.win).toBeGreaterThan(0.4); expect(r.week!.win).toBeLessThan(0.6);
});
it("a future week with zero totals still forecasts from games left", () => {
  const r = simulateMatchup(["PTS"], side({}, [{ games: [line({ PTS: 30 })], gamesLeft: 3 }]), side({}, [{ games: [line({ PTS: 10 })], gamesLeft: 3 }]));
  expect(r.categories[0]!.win).toBe(1);
});
it("week score: more categories won than lost wins; level is a draw", () => { /* 3 categories, 1 W 1 L 1 T is a draw */ });
it("an unsupported category blanks the week", () => { expect(simulateMatchup(["PTS", "DD"], a, b).week).toBeNull(); });
it("10,000 runs over two full rosters finish in under a second", () => { /* time it */ });
```

- [ ] **Step 2: Run to verify failure.** - [ ] **Step 3: Implement.** - [ ] **Step 4: Run to verify pass.**
- [ ] **Step 5: Commit** `feat(matchup): seeded simulation`

---

### Task 7: Service worker matchup inputs

**Files:**
- Create: `src/background/matchupService.ts`, `test/unit/matchupService.test.ts`
- Modify: `src/shared/messages.ts`, `src/background/index.ts`

**Interfaces:**
- Consumes: Task 1 schedule store, Task 2 `getLastGames`, Task 5 `gamesLeft`, existing `bootstrapPlayers`, mapping load and `getLastPlayed`.
- Produces:
  - Message `GetMatchupInputsRequest { type: "getMatchupInputs"; season: string; start: string; end: string; players: { yahooId: string; name: string; team: string }[] }` with `isGetMatchupInputsRequest`.
  - Response `GetMatchupInputsResponse { type: "getMatchupInputsResponse"; players: Record<string, { gamesLeft: number; games: GameLine[]; lastPlayedOld: boolean } | null>; staleSince: number | null }` (`null` for a player still unmapped after bootstrapping).
  - `export async function buildMatchupInputs(req, deps): Promise<GetMatchupInputsResponse>` with injected deps (mapping, bootstrap, schedule, last games, last played, `now`).

- [ ] **Step 1: Write the failing tests**

```ts
it("bootstraps players missing from the mapping before answering", async () => {
  // mapping lacks opponent "6400"; bootstrap adds it; response has data for "6400"
});
it("uses the player's current NBA team for games left", async () => { /* last games team MIN, Yahoo says SAC */ });
it("a player still unmapped comes back as null", async () => {});
it("passes on staleSince from the last games", async () => {});
```

- [ ] **Step 2: Run to verify failure.** - [ ] **Step 3: Implement** and register the handler in `index.ts` like `handleGetSpiderData` (same error mapping). - [ ] **Step 4: Run to verify pass**, then the full chain.
- [ ] **Step 5: Commit** `feat(matchup): service worker inputs for the forecast`

---

### Task 8: The panel, the page module and docs

**Files:**
- Create: `src/ui/matchup-panel.ts`, `src/pages/matchup.ts`, `test/unit/matchup-panel.test.ts`, `test/unit/pages.matchup.test.ts`
- Modify: `src/content/index.ts` (add `matchup` to `modules`), `vite.config.ts`, `docs/SMOKE.md`, `CLAUDE.md`, `README.md`

**Interfaces:**
- Consumes: Tasks 3 to 7.
- Produces:
  - `export function createMatchupPanel(view: PanelView): HTMLDivElement` (shadow DOM, Sage slab look, fonts via `ensureRadarFonts`) where `PanelView = { week: number; result: SimResult; labels: string[]; gamesLeft: [number, number]; notes: string[]; stale: string | null } | { week: number; unavailable: string }`
  - `src/pages/matchup.ts`: `export async function run(info: PageInfo): Promise<{ teardown: () => void }>`

- [ ] **Step 1: Write the failing panel tests**

```ts
it("headline, legend and most likely score", () => {
  // result.week { win: .86, draw: .08, loss: .06 }, mostLikely { w: 7, l: 4, t: 0, share: .31 }
  expect(text('[data-role="headline"]')).toBe("Win 86%");
  expect(text('[data-role="sub"]')).toBe("HoopRadar · Week 7 forecast · L10");
  expect(text('[data-role="most-likely"]')).toBe("Most likely 7-4 (31%)");
  expect(attr('[data-role="headline"]', "title")).toBe("Each player's L10 games replayed 10,000 times · 20 vs 21 games left");
});
it("most likely with ties reads a-b-c", () => { /* { w: 6, l: 4, t: 1 } -> "Most likely 6-4-1 (12%)" */ });
it("chips in label order with tone by threshold", () => {
  // 80 -> green, 20 -> red, 54 -> amber; text "FG%" over "54%"
});
it("unsupported category: chip '-' and the week odds line", () => {});
it("notes and the stale line render when present", () => {});
it("unavailable view shows one line", () => { expect(text('[data-role="unavailable"]')).toBe("Forecast unavailable: game logs could not be loaded"); });
```

- [ ] **Step 2: Write the failing page-module test** with the Task 3 fixture and a mocked `chrome.runtime.sendMessage`: the panel mounts directly above the totals table; Yahoo's table is unchanged; a week with no games left on either side mounts nothing; `teardown` removes the panel.
- [ ] **Step 3: Run to verify failure.**
- [ ] **Step 4: Implement** the panel and `run`: read the page, send `getMatchupInputs` for both rosters, build both `SimSide`s (counted players only), compute checksum notes, `simulateMatchup` with `seedFrom(...)`, render.
- [ ] **Step 5: Run to verify pass**, then the full chain.
- [ ] **Step 6: Docs.** `docs/SMOKE.md`: a "Matchup forecast" section (panel above the totals table mid-week; numbers stable on reload; a clearly won category reads high; hover text; games-left note absent or explained; a finished week shows no panel; nba.com offline gives `Forecast unavailable` or the stale line). `CLAUDE.md`: move the Matchups page from "Deferred" to "In scope" for the forecast only, and add gotchas learned (the schedule source, Matchups page structure). `README.md`: one bullet for the forecast.
- [ ] **Step 7: Commit** `feat(matchup): forecast panel on the Matchups page`
