import {buildF07Report, pairedAlternatives, summarizeCandidates, validationScoreBand} from "./recommendationValidationService";
import {replayRecommendationEngine, replayRecommendations} from "./recommendationBacktestService";
import {evaluateFixtureRecommendations} from "./recommendationEngineService";
import {buildHistoricalMatchHistory} from "./historicalMatchService";

const settings = {holdoutStart: "2026-09-01", modelVersion: "test", holdoutOnly: true};
const fixture = (DATE, extra = {}) => ({
  DATE, COUNTRY: "X", LEAGUE: "Y", HOME_TEAM: "Alpha", AWAY_TEAM: "Beta",
  HOME_SCORE: 2, AWAY_SCORE: 0, RESULT: "win", ...extra,
});

test.each([
  [49.99, "<50"], [50, "50–59.99"], [60, "60–69.99"], [70, "70–74.99"],
  [75, "75–79.99"], [80, "80–84.99"], [85, "85–89.99"], [90, "90–94.99"],
  [95, "95–100"], [100, "95–100"], [null, "Unknown"],
])("F07 score %s is assigned to %s", (score, label) => {
  expect(validationScoreBand(score)).toBe(label);
});

test("F07 audit identifies duplicate markets and bookings, conflicts and incomplete rows", () => {
  const rows = [
    fixture("2026-09-01", {BET_ID: "2026/09/01 - 1", BET_TYPE: "Win"}),
    fixture("01-Sep", {BET_ID: "2026/09/01 - 2", BET_TYPE: "Double Chance"}),
    fixture("2026-09-02"), fixture("2026-09-02", {AWAY_SCORE: 3}),
    fixture("2026-09-03", {RESULT: "pending", HOME_SCORE: ""}),
    fixture("invalid"), fixture("2026-09-04", {HOME_SCORE: "x"}),
  ];
  const replay = replayRecommendationEngine(rows, settings);
  const {integrity, market, teamCoverage, evaluated} = buildF07Report(rows, replay, settings);
  expect(integrity).toMatchObject({duplicateRows: 2, acrossBetIds: 1, acrossMarkets: 1,
    conflictingFixtures: 1, missingScores: 1, invalidScores: 1, unsettledStatus: 1, invalidDates: 1});
  expect(evaluated).toMatchObject({fixtures: 1, fixturesWithOtherCandidateCount: 0});
  expect(Object.keys(market)).toHaveLength(13);
  expect(market["SW home"]).toMatchObject({correct: 1, assessed: 1});
  expect(market["SW away"]).toMatchObject({incorrect: 1, assessed: 1});
  expect(teamCoverage.Neither.assessed).toBe(13);
});

test("F07 holdout-only replay warms history but never supplies same-day, future or source odds to the predictor", () => {
  const rows = [fixture("2026-09-03"), fixture("2026-08-31"),
    fixture("2026-09-01", {ODDS1: 1.1}), fixture("2026-09-01", {HOME_TEAM: "Gamma"})];
  const predictor = jest.fn(() => null);
  replayRecommendations(rows, predictor, settings);
  expect(predictor.mock.calls.map(([history]) => history.map(match => match.DATE))).toEqual([
    ["2026-08-31"], ["2026-08-31"], ["2026-08-31", "2026-09-01", "2026-09-01"],
  ]);
  expect(predictor.mock.calls.map(([, match]) => match.ODDS1)).toEqual([undefined, undefined, undefined]);
  expect(predictor.mock.calls.map(([, match]) => match.HOME_SCORE)).toEqual([undefined, undefined, undefined]);
});

test("F07 candidates reproduce live scores and eligibility using the same reduced input", () => {
  const history = Array.from({length: 12}, (_, index) => fixture("2026-08-" + (index + 10)));
  const target = fixture("2026-09-01", {ODDS1: 1.2, HOME_TEAM_GAMES_PLAYED: 8});
  const direct = evaluateFixtureRecommendations(buildHistoricalMatchHistory(history).matches, {
    DATE: target.DATE, COUNTRY: target.COUNTRY, LEAGUE: target.LEAGUE,
    HOME_TEAM: target.HOME_TEAM, AWAY_TEAM: target.AWAY_TEAM,
  });
  const replay = replayRecommendationEngine([...history, target], settings);
  expect(replay.candidateEvents.map(row => [row.score, row.marketEligible, row.stakeEligible])).toEqual(
    direct.ranked.map(card => [card.recommendation.modelScore, card.recommendation.eligible, card.stakeEligible]),
  );
  const report = buildF07Report([...history, target], replay, settings);
  expect(report.teamCoverage.Both.assessed).toBe(13);
  expect(report.selectionStatus.Rejected.assessed).toBeGreaterThan(0);
  expect(report.selectionStatus.Primary.assessed).toBe(1);
});

test("F07 never uses row-level Wilson for multiple candidates per fixture", () => {
  const rows = Array.from({length: 12}, (_, i) => [{fixtureKey: i, correct: i < 6}, {fixtureKey: i, correct: i < 6}]).flat();
  expect(summarizeCandidates(rows)).toMatchObject({settled: 24, settledFixtures: 12, wilson95: null});
  expect(summarizeCandidates(rows).clustered95[0]).toBeLessThan(0.5);
  expect(summarizeCandidates(rows.slice(0, 6)).clustered95).toBeNull();
});

test("F07 paired score gaps weight fixtures equally and exclude rejected alternatives", () => {
  const candidate = (fixtureKey, score, correct, chosen = false, stakeEligible = true) =>
    ({fixtureKey, score, correct, chosen, stakeEligible});
  const rows = [candidate("A", 90, true, true), candidate("A", 89.5, false), candidate("A", 89.4, true),
    candidate("A", 89.3, false, false, false), candidate("B", 88, false, true), candidate("B", 87.5, true)];
  expect(pairedAlternatives(rows)["<1"]).toMatchObject({pairs: 3, fixtures: 2, average: -0.25});
});

test("standings fallback is intentionally market eligible at 45 yet fails final selection", () => {
  const rows = evaluateFixtureRecommendations([], {
    ...fixture("2026-09-01"), ODDS1: 1.2, TOTAL_TEAMS_IN_LEAGUE: 10,
    HOME_TEAM_POSITION_NUMBER: 2, AWAY_TEAM_POSITION_NUMBER: 7,
    HOME_TEAM_GAMES_PLAYED: 10, AWAY_TEAM_GAMES_PLAYED: 10,
    HOME_TEAM_POINTS_FROM_TOP: 2, AWAY_TEAM_POINTS_FROM_TOP: 12,
    HOME_TEAM_POINTS_FROM_BOTTOM: 15, AWAY_TEAM_POINTS_FROM_BOTTOM: 5,
  });
  const candidate = rows.ranked.find(row => row.type === "Straight Win" && row.teamForBet === "Alpha");
  expect(candidate).toMatchObject({stakeEligible: false,
    recommendation: {totalBets: 0, eligible: true, modelScore: 45}});
  expect(candidate.rejectionDetails.map(item => item.id)).toContain("model-score");
});
