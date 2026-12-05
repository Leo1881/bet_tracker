import { buildHistoricalMatchHistory, parseFinalScore } from "./historicalMatchService";
const fixture = { DATE: "2026-11-01", COUNTRY: "England", LEAGUE: "Premier League", HOME_TEAM: "A", AWAY_TEAM: "B" };
const row = (home, away, extra = {}) => ({ ...fixture, HOME_SCORE: home, AWAY_SCORE: away, ...extra });

test("deduplicates across markets and tickets without mutating records", () => {
  const rows = [row(2, 0, { BET_ID: "1", BET_TYPE: "Win" }), row("2", "0", { BET_ID: "2", BET_TYPE: "Double Chance" })];
  const before = JSON.stringify(rows);
  expect(buildHistoricalMatchHistory(rows).matches).toHaveLength(1);
  expect(JSON.stringify(rows)).toBe(before);
});
test.each([[0,0,"D"],[0,2,"A"],[2,0,"H"],[1,1,"D"]])("valid score %s-%s", (h,a,outcome) => {
  expect(buildHistoricalMatchHistory([row(h,a)]).matches[0].outcome).toBe(outcome);
});
test.each([null, undefined, "", " ", "o", -1, 1.5, true, "2x"])("rejects invalid score %s", value => {
  expect(parseFinalScore(value)).toBeNull();
});
test("excludes incomplete fixtures and conflicting scores", () => {
  const result = buildHistoricalMatchHistory([row(1,0),row(2,0),row(null,0,{DATE:"2026-11-02"})]);
  expect(result.matches).toHaveLength(0);
  expect(result.diagnostics.conflicts).toHaveLength(1);
  expect(result.diagnostics.incompleteFixtures).toHaveLength(1);
});
test("valid score survives an unsettled duplicate", () => {
  expect(buildHistoricalMatchHistory([row("", ""),row(0,0)]).matches).toHaveLength(1);
});
test("missing identity is flagged; BET_ID is not required", () => {
  const result = buildHistoricalMatchHistory([row(1,0),row(1,0,{HOME_TEAM:""})]);
  expect(result.matches).toHaveLength(1);
  expect(result.diagnostics.missingIdentity).toEqual([1]);
});
