import {
  filterScoringPopulation, prepareScoringReport, scopeScoringReport, scoringChronology, scoringDefaults,
  scoringDefaultSort, scoringPage, scoringPopulation, scoringStats, scoringTrends, scoringViewDiagnostics,
} from "./scoringReportService";

const row = (overrides = {}) => ({
  DATE: "2026-10-01", BET_ID: "2026/09/30 - 1", COUNTRY: "ZA", LEAGUE: "Premier",
  HOME_TEAM: "United", AWAY_TEAM: "City", HOME_SCORE: 0, AWAY_SCORE: "0", RESULT: "Win", ...overrides,
});
const date = day => new Date(Date.UTC(2026, 9, day)).toISOString().slice(0, 10);
function run(data, values = {}) {
  const filters = {...scoringDefaults, ...values};
  const scope = scopeScoringReport(data, filters);
  const population = scoringPopulation(scope, filters.venue, filters.minimum, filters.rankMetric);
  return {scope, population, ...filterScoringPopulation(population, filters)};
}
const get = (population, name) => population.find(entry => entry.team.name === name);

test("uses original canonical fixtures to detect score conflicts before selection deduplication", () => {
  const source = [
    row(), row({DATE: "1-Oct", BET_ID: "2026/10/01 - 2", HOME_TEAM: " UNITED ", LEAGUE: " premier ", BET_TYPE: "Over 2.5", RESULT: "Pending"}),
    row({DATE: date(2)}), row({DATE: date(2), HOME_SCORE: 1}),
    row({DATE: date(2), HOME_SCORE: 1}), row({DATE: date(2), HOME_SCORE: ""}),
    row({DATE: date(3), HOME_SCORE: null}), row({DATE: date(3), HOME_SCORE: "2x"}),
    row({DATE: date(4), HOME_SCORE: " "}), row({DATE: date(5), HOME_SCORE: null}), row({DATE: date(5), HOME_SCORE: "3"}),
    row({DATE: "1-Oct", BET_ID: "2025/10/01 - 2", HOME_SCORE: 1}),
    row({DATE: date(1), COUNTRY: "GB"}), row({DATE: date(1), LEAGUE: "Other"}),
  ];
  const data = prepareScoringReport(source);
  expect(data.diagnostics).toMatchObject({raw: 14, identified: 8, duplicates: 6, scored: 5, conflicts: 1,
    missingScores: 4, invalidScores: 1, missingGroups: 1, invalidGroups: 1});
  expect(data.diagnostics.conflictRecords[0]).toMatchObject({date: date(2), scores: [[0, 0], [1, 0]]});
  expect(data.fixtures[0].date).toBe("2025-10-01");
  expect(data.allTeams.size).toBe(6);
  expect(source[1].HOME_TEAM).toBe(" UNITED ");
});

test.each([-1, -0.5, "-1", 1.2, "1.2", "2 goals", "1e2", "NaN", Infinity, true])("rejects invalid score %p", score => {
  const data = prepareScoringReport([row({HOME_SCORE: score})]);
  expect(data.diagnostics).toMatchObject({invalidScores: 1, invalidGroups: 1, scored: 0});
});

test("0–0 requires a settled RESULT and explicitly non-final fixtures are excluded", () => {
  const scored = ["Win", "Loss", "Pending", "Void", "Push", "Unknown", ""].map((RESULT, index) =>
    row({DATE: date(index + 1), RESULT}));
  const data = prepareScoringReport([...scored,
    row({DATE: date(8), MATCH_STATUS: "in_progress"}), row({DATE: date(8), HOME_SCORE: 0}),
    row({DATE: date(9), FIXTURE_STATUS: "abandoned"}), row({DATE: date(10), is_final: false}),
    row({DATE: date(11), STATUS: "pending"}),
    row({DATE: "unknown"}), row({DATE: date(12), COUNTRY: ""}),
    row({DATE: date(13), AWAY_TEAM: " UNITED "}),
  ]);
  expect(data.diagnostics).toMatchObject({scored: 3, incompleteRows: 3, incompleteGroups: 3,
    unresolvedDates: 1, missingFields: 1, missingIdentity: 3, identicalTeams: 1});
  expect(data.fixtures.every(fixture => fixture.totalGoals === 0)).toBe(true);
  expect(data.referenceDate).toBe(date(11));
  expect(run(data, {minimum: 1}).qualified[0].stats).toMatchObject({sample: 3, cleanSheets: 3, failedToScore: 3, bttsYes: 0, bttsNo: 3});
});

test("uses independent home and away samples and ranks the full venue population before search", () => {
  const data = prepareScoringReport([
    row({HOME_SCORE: 3, AWAY_SCORE: 0}),
    row({DATE: date(2), HOME_SCORE: 1, AWAY_SCORE: 0}),
    row({DATE: date(3), HOME_TEAM: "City", AWAY_TEAM: "United", HOME_SCORE: 0, AWAY_SCORE: 4}),
    row({DATE: date(4), HOME_TEAM: "Rovers", AWAY_TEAM: "City", HOME_SCORE: 3, AWAY_SCORE: 2}),
    row({DATE: date(5), HOME_TEAM: "Rovers", AWAY_TEAM: "City", HOME_SCORE: 5, AWAY_SCORE: 2}),
  ]);
  const home = run(data, {venue: "home", minimum: 2, search: " UNITED "});
  expect(home.qualified[0]).toMatchObject({rank: 2, eligible: 2, stats: {sample: 2, metrics: {scored: 2, conceded: 0}}});
  expect(home.scope.benchmarks.values().next().value).toMatchObject({sample: 5, metrics: {scored: 2.4, conceded: 1.6, total: 4}});
  const away = run(data, {venue: "away", minimum: 1});
  expect(get(away.qualified, "united")).toMatchObject({rank: 1, stats: {sample: 1, metrics: {scored: 4, conceded: 0}}});
  expect(get(away.population, "rovers").stats).toMatchObject({sample: 0, metrics: {scored: null, conceded: null, btts: null}});
  expect(run(data, {venue: "away", minimum: 2, search: "United"})).toMatchObject({matching: 1, insufficient: 1, qualified: []});
});

test("all goal-line, BTTS, team scoring and distribution counts reconcile to integer fixture totals", () => {
  const fixtures = [[0, 0], [1, 0], [0, 2], [2, 1], [3, 1], [4, 1], [5, 2]].map(([scored, conceded]) =>
    ({scored, conceded, totalGoals: scored + conceded}));
  const stats = scoringStats(fixtures);
  expect(stats).toMatchObject({sample: 7, distribution: [1, 1, 1, 1, 1, 1, 1], bttsYes: 4, bttsNo: 3, cleanSheets: 2, failedToScore: 2});
  expect(Object.values(stats.lines).map(line => line.over)).toEqual([6, 5, 4, 3, 2, 1]);
  for (const line of Object.values(stats.lines)) {
    expect(line.over + line.under).toBe(7);
    expect(line.overRate + line.underRate).toBeCloseTo(100);
  }
  expect(stats.lines[2.5].overWilson).toBeCloseTo(25.0454, 3);
  expect(scoringStats([]).lines[2.5]).toMatchObject({sample: 0, overRate: null, overWilson: null});
});

test("uses deterministic dated fixtures for windows, streaks and numeric recent changes", () => {
  const fixtures = [0, 3, 3, 1, 4, 2, 0].map((scored, index) => ({
    date: date(index < 2 ? 1 : index), key: String(index), scored, conceded: 0, totalGoals: scored,
  }));
  const first = scoringChronology([...fixtures].reverse());
  expect(first).toEqual(scoringChronology(fixtures));
  expect(first.tiedDays).toBe(1);
  expect(first.recent.map(item => item.sample)).toEqual([5, 7, 7]);
  expect(first.streaks.find(item => item.line === 2.5)).toMatchObject({current: 2, outcome: "Under", longest: {Over: 2, Under: 2}});
  const trends = scoringTrends(first.recent[0], scoringStats(fixtures));
  expect(trends["over2.5"]).toBeCloseTo(40 - 300 / 7);
  expect(trends.conceded).toBe(0);
  expect(first.newest[0].key).toBe("6");
});

test("applies geography, calendar boundaries and advanced bounds before pagination", () => {
  const data = prepareScoringReport([
    row({DATE: "2026-09-01"}), row({DATE: "2026-09-02", HOME_SCORE: 2}),
    row({DATE: "2026-10-01", HOME_SCORE: 4}), row({DATE: "2026-10-01", COUNTRY: "GB"}),
    row({DATE: "2026-11-01", FIXTURE_STATUS: "scheduled"}),
  ]);
  const recent = run(data, {country: "za", league: JSON.stringify(["za", "premier"]), days: "30", minimum: 2,
    bounds: {scored: {min: "2", max: "5"}}});
  expect(recent.qualified.map(entry => entry.team.name)).toEqual(["united"]);
  expect(recent.qualified[0].stats).toMatchObject({sample: 2, metrics: {scored: 3}});
  expect(data.referenceDate).toBe("2026-10-01");
  expect(scoringViewDiagnostics(recent.scope, {search: "united", venue: "away"}).scored).toBe(0);
  expect(run(data, {days: "custom", from: "2026-10-02", to: "2026-10-01"}).scope.error).toMatch(/Start date/);
  expect(run(data, {days: "custom", from: "2026-09-02", to: "2026-09-02", minimum: 1}).qualified).toHaveLength(2);
  expect(run(data, {bounds: {btts: {min: "101", max: ""}}}).error).toMatch(/0 to 100/);
  expect(run(data, {bounds: {scored: {min: "3", max: "2"}}}).error).toMatch(/minimum/);
});

test("does not truncate eligible teams before deterministic sorting and pagination", () => {
  const rows = Array.from({length: 85}, (_, index) => row({
    HOME_TEAM: `Team ${String(index).padStart(2, "0")}`, AWAY_TEAM: `Opponent ${index}`, HOME_SCORE: index % 5,
  }));
  const data = prepareScoringReport(rows);
  const result = run(data, {minimum: 1, venue: "home"});
  expect(result.qualified).toHaveLength(85);
  expect(scoringPage(result.qualified, scoringDefaultSort, "2.5", 4, 25).rows).toHaveLength(10);
  const sorted = scoringPage(result.qualified, {key: "scored", direction: "desc"}, "2.5", 1, 25);
  expect(sorted.rows[0].team.label).toBe("Team 04");
  const overall = run(data, {minimum: 1}).qualified;
  expect(scoringPage(overall, {key: "recent:total", direction: "asc"}, "2.5", 1, 25).rows[0].stats.metrics.total).toBe(0);
});
