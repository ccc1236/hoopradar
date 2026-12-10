import { beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { readMatchupPage, type MatchupPage } from "../../src/content/matchupPage.js";

const HTML = readFileSync("test/fixtures/yahoo/matchup.html", "utf8");
let page: MatchupPage;

beforeAll(() => {
  document.documentElement.innerHTML = HTML;
  page = readMatchupPage(document)!;
});

describe("readMatchupPage", () => {
  it("reads the week and its dates from the day strip", () => {
    expect(page.week).toBe(7);
    expect(page.start).toBe("2026-11-30");
    expect(page.end).toBe("2026-12-13");
  });

  it("reads categories in order and marks non-scoring ones", () => {
    expect(page.categories.map((c) => c.label)).toEqual(["FGM/A", "FG%", "FTM", "FTA", "FT%", "3PTM", "PTS", "REB", "AST", "ST", "BLK", "TO", "A/T"]);
    expect(page.categories.filter((c) => !c.scoring).map((c) => c.label)).toEqual(["FGM/A", "FTA"]);
    expect(page.categories[0]!.title).toBe("Field Goals Made/Field Goals Attempted");
    expect(page.categories[12]!.title).toBe("Assist/Turnover Ratio");
  });

  it("reads both teams' names, remaining games and totals", () => {
    expect(page.teams.map((t) => t.name)).toEqual(["Team A", "Team B"]);
    expect(page.teams[0].remaining).toBe(20);
    expect(page.teams[1].remaining).toBe(21);
    expect(page.teams[0].totals["FGM/A"]).toBe("273/534");
    expect(page.teams[0].totals["A/T"]).toBe("2.75");
    expect(page.teams[1].totals["TO"]).toBe("51");
  });

  it("reads each roster with slot, status and NBA team", () => {
    const cade = page.teams[0].players.find((p) => p.name === "Cade Cunningham")!;
    expect(cade).toEqual({ yahooId: "6512", name: "Cade Cunningham", yahooTeam: "DET", positions: ["PG", "SG"], slot: "PG", status: "O" });
    expect(page.teams[0].players.find((p) => p.name === "Dylan Harper")!.status).toBe("Q");
    expect(page.teams[0].players.find((p) => p.name === "Darius Garland")!.status).toBeNull();
    expect(page.teams[0].players).toHaveLength(12); // empty slots are skipped
    expect(page.teams[1].players.find((p) => p.name === "Paolo Banchero")!.slot).toBe("IL");
    expect(page.teams[1].players.find((p) => p.name === "Ayo Dosunmu")!.slot).toBe("--");
  });

  it("reads each player's eligible positions", () => {
    expect(page.teams[0].players.find((p) => p.name === "Cade Cunningham")!.positions).toEqual(["PG", "SG"]);
    expect(page.teams[1].players.find((p) => p.name === "Ayo Dosunmu")!.positions).toEqual(["PG", "SG"]);
  });

  it("reads each team's active slots, including empty ones, without bench, IL or removed rows", () => {
    expect(page.teams[0].slots).toEqual(["PG", "SG", "G", "SF", "PF", "F", "C", "Util", "Util"]);
    expect(page.teams[1].slots).toEqual(["PG", "SG", "G", "SF", "PF", "F", "C", "Util", "Util"]);
  });

  it("keeps the totals table for placing the panel", () => {
    expect(page.totalsTable.tagName).toBe("TABLE");
    expect(page.totalsTable.textContent).toContain("FGM/A*");
  });

  it("returns null on a page without a totals table", () => {
    const doc = document.implementation.createHTMLDocument("x");
    doc.body.innerHTML = "<p>nothing</p>";
    expect(readMatchupPage(doc)).toBeNull();
  });
});
