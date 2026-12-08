import { describe, expect, it } from "vitest";
import { shareAsOf, shareFilename, shareStripText } from "../../src/shared/shareText.js";
import type { SpiderData } from "../../src/shared/spider.js";

const data: SpiderData = {
  name: "Leaky Black", team: "SAC", position: "", perMode: "PerGame",
  windows: { season: null, L10: null, L5: null },
};
const dec8 = new Date(2026, 11, 8, 15, 0).getTime();

describe("shareStripText", () => {
  it("strip facts name the season, Per mode and as-of date", () => {
    expect(shareStripText("PerGame", dec8, new Date(2026, 11, 8))).toEqual({
      facts: "2026-27 · Per Game · As of Dec 8",
      legal: "Data: nba.com. Not affiliated with Yahoo or the NBA",
    });
    expect(shareStripText("Per36", dec8, new Date(2026, 11, 8)).facts).toBe("2026-27 · Per 36 · As of Dec 8");
  });
});

describe("shareAsOf", () => {
  it("as of is the saved-data date when the card shows saved data", () => {
    const nov3 = new Date(2026, 10, 3).getTime();
    expect(shareAsOf({ ...data, staleSince: nov3 }, dec8)).toBe(nov3);
    expect(shareAsOf(data, dec8)).toBe(dec8);
  });
});

describe("shareFilename", () => {
  it("filenames slug the name and carry the as-of date and layout", () => {
    expect(shareFilename("Leaky Black", dec8, "tall")).toBe("hoopradar-leaky-black-2026-12-08-tall.png");
    expect(shareFilename("Nikola Jokić", dec8, "wide")).toBe("hoopradar-nikola-jokic-2026-12-08-wide.png");
    expect(shareFilename("D'Angelo Russell", dec8, "wide")).toBe("hoopradar-dangelo-russell-2026-12-08-wide.png");
    expect(shareFilename("Jaren Jackson Jr.", dec8, "tall")).toBe("hoopradar-jaren-jackson-jr-2026-12-08-tall.png");
  });
});
