import { describe, it, expect } from "vitest";
import { detectPage } from "../../src/content/pageDetect.js";

describe("detectPage", () => {
  it("identifies the My Team page (literal /team)", () => {
    expect(detectPage("https://basketball.fantasysports.yahoo.com/nba/123456/team"))
      .toEqual({ kind: "myTeam", leagueId: "123456" });
  });
  it("identifies the My Team page (numeric team ID)", () => {
    expect(detectPage("https://basketball.fantasysports.yahoo.com/nba/9144/1"))
      .toEqual({ kind: "myTeam", leagueId: "9144" });
  });
  it("identifies the My Team page (numeric team ID plus /team, with query)", () => {
    expect(detectPage("https://basketball.fantasysports.yahoo.com/nba/624/1/team?&date=2026-10-20&stat1=AS&stat2=AS_2026"))
      .toEqual({ kind: "myTeam", leagueId: "624" });
  });
  it("identifies the Players page", () => {
    expect(detectPage("https://basketball.fantasysports.yahoo.com/nba/123456/players"))
      .toEqual({ kind: "players", leagueId: "123456" });
  });
  it("identifies the Players page with query string", () => {
    expect(detectPage("https://basketball.fantasysports.yahoo.com/nba/123456/players?status=A&pos=PG"))
      .toEqual({ kind: "players", leagueId: "123456" });
  });
  it("treats Yahoo's player search results as the Players page", () => {
    expect(detectPage("https://basketball.fantasysports.yahoo.com/nba/89784/playersearch?&search=lebron"))
      .toEqual({ kind: "players", leagueId: "89784" });
  });
  it("treats a cleared player search as the Players page", () => {
    expect(detectPage("https://basketball.fantasysports.yahoo.com/nba/89784/playersearch?&search="))
      .toEqual({ kind: "players", leagueId: "89784" });
  });
  it("returns unknown for unrelated routes", () => {
    expect(detectPage("https://basketball.fantasysports.yahoo.com/nba/123456/draftresults"))
      .toEqual({ kind: "unknown" });
  });
  it("returns unknown for non-Yahoo URLs", () => {
    expect(detectPage("https://example.com/nba/123/team"))
      .toEqual({ kind: "unknown" });
  });
  it("identifies the Matchups page, with or without a week in the query", () => {
    expect(detectPage("https://basketball.fantasysports.yahoo.com/nba/623/matchup"))
      .toEqual({ kind: "matchup", leagueId: "623" });
    expect(detectPage("https://basketball.fantasysports.yahoo.com/nba/623/matchup?week=7&mid1=1&mid2=4"))
      .toEqual({ kind: "matchup", leagueId: "623" });
  });
});
