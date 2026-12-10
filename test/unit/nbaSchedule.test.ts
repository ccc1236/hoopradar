import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { createScheduleStore, fetchScheduleJson, parseSchedule, scheduleUrl } from "../../src/background/nbaSchedule.js";
import { RateLimitedError, UpstreamUnavailableError } from "../../src/background/nbaClient.js";

const sample: unknown = JSON.parse(readFileSync("test/fixtures/nba/schedule-sample.json", "utf8"));
const HOUR = 60 * 60 * 1000;

function memCache() {
  const m = new Map<string, unknown>();
  return {
    get: async <T>(k: string) => (m.has(k) ? (m.get(k) as T) : null),
    set: async <T>(k: string, v: T) => void m.set(k, v),
  };
}

describe("parseSchedule", () => {
  it("parses games with UTC tip-off, Eastern game date and tricodes", () => {
    const games = parseSchedule(sample);
    expect(games[0]).toEqual({
      gameId: "0022601216",
      date: "2026-12-10",
      tipoffMs: Date.parse("2026-12-11T00:00:00Z"),
      home: "CHA",
      away: "NYK",
    });
  });

  it("keeps regular-season games only, so the NBA Cup final (006) is left out", () => {
    const ids = parseSchedule(sample).map((g) => g.gameId);
    expect(ids).toHaveLength(5);
    expect(ids).not.toContain("0062600001");
  });

  it("ignores a malformed response instead of throwing", () => {
    expect(parseSchedule({})).toEqual([]);
    expect(parseSchedule(null)).toEqual([]);
    expect(parseSchedule({ leagueSchedule: { gameDates: [{ games: [{ gameId: "0022600001" }] }] } })).toEqual([]);
  });
});

describe("createScheduleStore", () => {
  it("fetches once and serves from cache within 24 hours", async () => {
    let now = 0;
    const fetchJson = vi.fn(async () => sample);
    const store = createScheduleStore({ cache: memCache(), fetchJson, url: () => "u", now: () => now });
    expect(await store.getGames("2026-27")).toHaveLength(5);
    now = 23 * HOUR;
    await store.getGames("2026-27");
    expect(fetchJson).toHaveBeenCalledTimes(1);
  });

  it("refetches after 24 hours and keeps the saved copy if the refresh fails", async () => {
    let now = 0;
    const fetchJson = vi.fn(async () => sample);
    const store = createScheduleStore({ cache: memCache(), fetchJson, url: () => "u", now: () => now });
    await store.getGames("2026-27");
    now = 25 * HOUR;
    fetchJson.mockRejectedValueOnce(new Error("down"));
    expect(await store.getGames("2026-27")).toHaveLength(5);
    expect(fetchJson).toHaveBeenCalledTimes(2);
  });

  it("treats an empty parse as a failure rather than saving it", async () => {
    let now = 0;
    const fetchJson = vi.fn(async (): Promise<unknown> => sample);
    const store = createScheduleStore({ cache: memCache(), fetchJson, url: () => "u", now: () => now });
    await store.getGames("2026-27");
    now = 25 * HOUR;
    fetchJson.mockResolvedValueOnce({});
    expect(await store.getGames("2026-27")).toHaveLength(5);
  });

  it("throws when there is no saved copy and the fetch fails", async () => {
    const store = createScheduleStore({ cache: memCache(), fetchJson: async () => { throw new Error("down"); }, url: () => "u" });
    await expect(store.getGames("2026-27")).rejects.toThrow("down");
  });

  it("asks the stats endpoint for the given season", async () => {
    const fetchJson = vi.fn(async () => sample);
    const store = createScheduleStore({ cache: memCache(), fetchJson, url: scheduleUrl });
    await store.getGames("2026-27");
    expect(fetchJson).toHaveBeenCalledWith("https://stats.nba.com/stats/scheduleleaguev2?LeagueID=00&Season=2026-27");
  });
});

describe("fetchScheduleJson", () => {
  const res = (status: number, body: unknown = {}) => ({ ok: status >= 200 && status < 300, status, json: async () => body }) as unknown as Response;

  it("returns the JSON body", async () => {
    expect(await fetchScheduleJson("u", async () => res(200, { a: 1 }))).toEqual({ a: 1 });
  });

  it("no network is an nba.com outage, not an unknown error", async () => {
    await expect(fetchScheduleJson("u", async () => { throw new TypeError("Failed to fetch"); })).rejects.toBeInstanceOf(UpstreamUnavailableError);
  });

  it("403 and 429 are a block; other failures an outage", async () => {
    await expect(fetchScheduleJson("u", async () => res(403))).rejects.toBeInstanceOf(RateLimitedError);
    await expect(fetchScheduleJson("u", async () => res(429))).rejects.toBeInstanceOf(RateLimitedError);
    await expect(fetchScheduleJson("u", async () => res(503))).rejects.toBeInstanceOf(UpstreamUnavailableError);
  });
});
