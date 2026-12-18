import { buildHistoricalMatchHistory, parseFinalScore } from "./historicalMatchService";
const fixture = { DATE: "2026-11-01", COUNTRY: "England", LEAGUE: "Premier League", HOME_TEAM: "A", AWAY_TEAM: "B" };
const row = (home, away, extra = {}) => ({ ...fixture, RESULT:"Win", HOME_SCORE: home, AWAY_SCORE: away, ...extra });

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

test("normalizes short dates across market rows and uses the fixture year", () => {
  const short = row(2, 0, {DATE: "02-Jan", BET_ID: "2026/12/30 - 638", BET_TYPE: "Win"});
  const result = buildHistoricalMatchHistory([
    short,
    row(2, 0, {DATE: "2027-01-02", BET_TYPE: "Over/Under"}),
    row(0, 0, {DATE: "2026-01-02"}),
    row(2, 0, {DATE: "02-Jan"}),
    row(2, 0, {DATE: "02-Jan", BET_ID: "invalid"}),
  ]);
  expect(result.matches).toHaveLength(3);
  expect(result.matches[2].normalizedDate).toBe("2025-01-02");
  expect(result.matches[0]).toMatchObject({DATE: short.DATE, BET_ID: short.BET_ID, normalizedDate: "2027-01-02"});
  expect(result.diagnostics.invalidDates).toEqual([4]);
});

test("flags conflicts across full and shortened dates", () => {
  const result = buildHistoricalMatchHistory([
    row(2, 0, {DATE: "31-Dec", BET_ID: "2027/01/01 - 002"}),
    row(0, 0, {DATE: "2026-12-31"}),
  ]);
  expect(result.matches).toEqual([]);
  expect(result.diagnostics.conflicts[0].scores).toEqual([[2, 0], [0, 0]]);
});

test.each(["", " ", null, undefined, "Live", "Pending", "Cancelled", "Void", "Push", "Unknown"])(
  "ignores an unconfirmed score (%s) even when a different slip later settles", RESULT => {
    const live = row(1, 0, {RESULT});
    expect(buildHistoricalMatchHistory([live]).matches).toHaveLength(0);
    const {matches, diagnostics} = buildHistoricalMatchHistory([live, row(1, 1, {RESULT: " loss "})]);
    expect(matches).toHaveLength(1);
    expect(matches[0].outcome).toBe("D");
    expect(diagnostics.conflicts).toHaveLength(0);
  },
);
