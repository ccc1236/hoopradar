import { describe, expect, it, vi } from "vitest";
import { createOwnWindowsStore } from "../../src/background/ownWindowsStore.js";
import { RateLimitedError, UpstreamUnavailableError } from "../../src/background/nbaClient.js";
import type { GameLogRow } from "../../src/background/nbaGameLogs.js";
import { GAME_FIELDS } from "../../src/shared/matchup.js";

const HOUR = 60 * 60 * 1000;
const T0 = new Date("2026-11-07T12:00:00").getTime();

function row(playerId: number, gameId: string, day: string, stats: Record<string, number | null>): GameLogRow {
  return { playerId, name: `P${playerId}`, team: "HOU", gameId, gameDate: `${day}T00:00:00`, stats };
}
const BASE = [1, 2, 3, 4, 5, 6].map((d) => row(1, `g${d}`, `2026-11-0${d}`, { MIN: 30, PTS: d, FGM: 1, FGA: 2, FG3M: 0, FTM: 0, FTA: 0 }));
const ADV = BASE.map((r) => ({ ...r, stats: { USG_PCT: 0.2, POSS: 60 } }));

function setup(opts: { base?: GameLogRow[]; adv?: GameLogRow[] } = {}) {
  const mem = new Map<string, unknown>();
  const cache = {
    get: async <T>(k: string) => (mem.has(k) ? (mem.get(k) as T) : null),
    set: async <T>(k: string, v: T) => void mem.set(k, v),
  };
  const fetchLogs = vi.fn(async (_s: string, m: "Base" | "Advanced") => (m === "Base" ? opts.base ?? BASE : opts.adv ?? ADV));
  const onBlocked = vi.fn();
  let t = T0;
  const store = createOwnWindowsStore({ cache, fetchLogs, onBlocked, now: () => t });
  return { store, fetchLogs, onBlocked, mem, advance: (ms: number) => (t += ms) };
}

describe("ownWindowsStore", () => {
  it("downloads Base and Advanced once on a cold store", async () => {
    const { store, fetchLogs } = setup();
    const r = await store.getRows("2026-27", 5, "PerGame");
    expect(fetchLogs.mock.calls.map((c) => c[1]).sort()).toEqual(["Advanced", "Base"]);
    expect(r.staleSince).toBeNull();
    expect(r.rows[0]!.stats.GP).toBe(5);
    expect(r.rows[0]!.stats.PTS).toBe((2 + 3 + 4 + 5 + 6) / 5);
  });

  it("serves every window and Per mode from one download", async () => {
    const { store, fetchLogs } = setup();
    await store.getRows("2026-27", 5, "PerGame");
    const l10 = await store.getRows("2026-27", 10, "Per36");
    expect(l10.rows[0]!.stats.GP).toBe(6);
    expect(fetchLogs).toHaveBeenCalledTimes(2);
  });

  it("shares one download between concurrent callers", async () => {
    const { store, fetchLogs } = setup();
    await Promise.all([store.getRows("2026-27", 5, "PerGame"), store.getRows("2026-27", 10, "PerGame"), store.getRows("2026-27", 5, "Per36")]);
    expect(fetchLogs).toHaveBeenCalledTimes(2);
  });

  it("downloads again when forced", async () => {
    const { store, fetchLogs } = setup();
    await store.getRows("2026-27", 5, "PerGame");
    await store.getRows("2026-27", 5, "PerGame", true);
    expect(fetchLogs).toHaveBeenCalledTimes(4);
  });

  it("keeps using saved rows for 6 hours, then downloads again", async () => {
    const { store, fetchLogs, advance } = setup();
    await store.getRows("2026-27", 5, "PerGame");
    advance(6 * HOUR - 1);
    await store.getRows("2026-27", 5, "PerGame");
    expect(fetchLogs).toHaveBeenCalledTimes(2);
    advance(2);
    await store.getRows("2026-27", 5, "PerGame");
    expect(fetchLogs).toHaveBeenCalledTimes(4);
  });

  it("falls back to saved rows when a later download fails, saying how old they are", async () => {
    const { store, fetchLogs, advance } = setup();
    await store.getRows("2026-27", 5, "PerGame");
    advance(30 * 24 * HOUR);
    fetchLogs.mockRejectedValue(new UpstreamUnavailableError(500));
    const r = await store.getRows("2026-27", 5, "PerGame");
    expect(r.staleSince).toBe(T0);
    expect(r.rows[0]!.stats.GP).toBe(5);
  });

  it("rethrows when a download fails with nothing saved", async () => {
    const { store, fetchLogs } = setup();
    fetchLogs.mockRejectedValue(new UpstreamUnavailableError(500));
    await expect(store.getRows("2026-27", 5, "PerGame")).rejects.toBeInstanceOf(UpstreamUnavailableError);
  });

  it("reports rate limiting once so the cooldown applies", async () => {
    const { store, fetchLogs, onBlocked } = setup();
    fetchLogs.mockRejectedValue(new RateLimitedError());
    await expect(store.getRows("2026-27", 5, "PerGame")).rejects.toBeInstanceOf(RateLimitedError);
    expect(onBlocked).toHaveBeenCalledTimes(1);
  });

  it("treats only one measure having rows as a failure", async () => {
    const { store } = setup({ adv: [] });
    await expect(store.getRows("2026-27", 5, "PerGame")).rejects.toBeInstanceOf(UpstreamUnavailableError);
  });

  it("returns no rows and no error before the season starts", async () => {
    const { store } = setup({ base: [], adv: [] });
    expect(await store.getRows("2026-27", 5, "PerGame")).toEqual({ rows: [], staleSince: null });
  });

  it("stops at once when nba.com refuses Base, without asking for Advanced", async () => {
    const { store, fetchLogs } = setup();
    fetchLogs.mockImplementation(async (_s, m) => {
      if (m === "Base") throw new RateLimitedError();
      return ADV;
    });
    await expect(store.getRows("2026-27", 5, "PerGame")).rejects.toBeInstanceOf(RateLimitedError);
    expect(fetchLogs.mock.calls.map((c) => c[1])).toEqual(["Base"]);
  });

  it("does not retry a failed download for 5 minutes, using saved rows meanwhile", async () => {
    const { store, fetchLogs, advance } = setup();
    await store.getRows("2026-27", 5, "PerGame");
    advance(7 * HOUR);
    fetchLogs.mockClear();
    fetchLogs.mockRejectedValue(new UpstreamUnavailableError(503));
    await store.getRows("2026-27", 10, "PerGame");
    const second = await store.getRows("2026-27", 5, "PerGame");
    expect(fetchLogs).toHaveBeenCalledTimes(1);
    expect(second.staleSince).toBe(T0);
    advance(5 * 60 * 1000 + 1);
    await store.getRows("2026-27", 5, "PerGame");
    expect(fetchLogs).toHaveBeenCalledTimes(2);
  });

  it("repeats the error without retrying for 5 minutes when nothing is saved", async () => {
    const { store, fetchLogs } = setup();
    fetchLogs.mockRejectedValue(new UpstreamUnavailableError(503));
    await expect(store.getRows("2026-27", 10, "PerGame")).rejects.toBeInstanceOf(UpstreamUnavailableError);
    await expect(store.getRows("2026-27", 5, "PerGame")).rejects.toBeInstanceOf(UpstreamUnavailableError);
    expect(fetchLogs).toHaveBeenCalledTimes(1);
  });

  it("lets Refresh try again straight after a failure", async () => {
    const { store, fetchLogs } = setup();
    fetchLogs.mockRejectedValueOnce(new UpstreamUnavailableError(503));
    await expect(store.getRows("2026-27", 5, "PerGame")).rejects.toBeInstanceOf(UpstreamUnavailableError);
    expect((await store.getRows("2026-27", 5, "PerGame", true)).staleSince).toBeNull();
  });

  it("marks saved rows as stale when a later download comes back empty", async () => {
    const { store, fetchLogs, advance } = setup();
    await store.getRows("2026-27", 5, "PerGame");
    advance(7 * HOUR);
    fetchLogs.mockResolvedValue([]);
    expect((await store.getRows("2026-27", 5, "PerGame")).staleSince).toBe(T0);
  });

  it("does not repeat an empty download within the hour, then checks again", async () => {
    const { store, fetchLogs, advance } = setup({ base: [], adv: [] });
    await store.getRows("2026-27", 5, "PerGame");
    await store.getRows("2026-27", 5, "PerGame");
    expect(fetchLogs).toHaveBeenCalledTimes(2);
    advance(HOUR + 1);
    await store.getRows("2026-27", 5, "PerGame");
    expect(fetchLogs).toHaveBeenCalledTimes(4);
  });

  it("does not overwrite saved rows with an empty download", async () => {
    const { store, fetchLogs, advance } = setup();
    await store.getRows("2026-27", 5, "PerGame");
    advance(7 * HOUR);
    fetchLogs.mockResolvedValue([]);
    const r = await store.getRows("2026-27", 5, "PerGame");
    expect(r.rows[0]!.stats.GP).toBe(5);
  });

  it("uses a cache key apart from the old LastNGames entries", async () => {
    const { store, mem } = setup();
    await store.getRows("2026-27", 5, "PerGame");
    expect([...mem.keys()]).toEqual(["own:v1:2026-27"]);
  });

  it("returns last played for a known player, without downloading", async () => {
    const { store, fetchLogs } = setup();
    expect(await store.getLastPlayed("2026-27", 1)).toBeNull();
    expect(fetchLogs).not.toHaveBeenCalled();
    await store.getRows("2026-27", 5, "PerGame");
    expect((await store.getLastPlayed("2026-27", 1))!.date).toBe("2026-11-06T00:00:00");
    expect(await store.getLastPlayed("2026-27", 999)).toBeNull();
  });

  it("getLastGames returns only the asked players, newest first", async () => {
    const base = [...BASE, row(2, "h1", "2026-11-02", { MIN: 20, PTS: 9 })];
    const adv = base.map((r) => ({ ...r, stats: { USG_PCT: 0.2, POSS: 60 } }));
    const { store } = setup({ base, adv });
    const r = await store.getLastGames("2026-27", [1, 99]);
    expect(Object.keys(r.players)).toEqual(["1"]);
    expect(r.players[1]!.games.length).toBe(6);
    expect(r.players[1]!.games[0]![GAME_FIELDS.indexOf("PTS")]).toBe(6); // newest game
    expect(r.players[1]!.team).toBe("HOU");
    expect(r.staleSince).toBeNull();
  });

  it("an old saved entry without last10 triggers one download", async () => {
    const { store, fetchLogs, mem } = setup();
    mem.set("own:v1:2026-27", { fetchedAt: T0, rows: { "5:PerGame": [] }, lastPlayed: {} });
    const r = await store.getLastGames("2026-27", [1]);
    expect(fetchLogs).toHaveBeenCalledTimes(2);
    expect(r.players[1]!.games.length).toBe(6);
  });

  it("getLastGames falls back to saved games with the stale date when a refresh fails", async () => {
    const { store, fetchLogs, advance } = setup();
    await store.getLastGames("2026-27", [1]);
    advance(7 * HOUR);
    fetchLogs.mockRejectedValueOnce(new UpstreamUnavailableError(503));
    const r = await store.getLastGames("2026-27", [1]);
    expect(r.players[1]!.games.length).toBe(6);
    expect(r.staleSince).toBe(T0);
  });

  it("saved games from an older field list download once", async () => {
    const { store, fetchLogs, mem } = setup();
    await store.getLastGames("2026-27", [1]);
    const saved = mem.get("own:v1:2026-27") as Record<string, unknown>;
    mem.set("own:v1:2026-27", { ...saved, lastGamesFields: "FGM,FGA" });
    await store.getLastGames("2026-27", [1]);
    expect(fetchLogs).toHaveBeenCalledTimes(4);
  });
});
