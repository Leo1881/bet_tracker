import { buildHistoricalMatchHistory } from "./historicalMatchService";
import { evaluateFixtureRecommendations } from "./recommendationEngineService";
import { replayRecommendationEngine } from "./recommendationBacktestService";

const fixture = {DATE: "2026-12-25", COUNTRY: "X", LEAGUE: "Cup", HOME_TEAM: "A", AWAY_TEAM: "B"};
const result = (day, home = "A", away = "C", homeScore = 2, awayScore = 0) => ({
  ...fixture, DATE: "2026-12-" + String(day).padStart(2, "0"), HOME_TEAM: home, AWAY_TEAM: away,
  HOME_SCORE: homeScore, AWAY_SCORE: awayScore,
});
const twenty = Array.from({length: 20}, (_, index) => result(index + 1));
const evaluate = (rows, bet = fixture) =>
  evaluateFixtureRecommendations(buildHistoricalMatchHistory(rows).matches, bet);

test("the live engine exposes all candidates and can select Straight Win", () => {
  const {ranked, best} = evaluate(twenty, {...fixture, ODDS1: 1.2});
  expect(ranked).toHaveLength(13);
  expect(ranked.filter(candidate => candidate.type === "Double Chance").map(candidate => candidate.marketKey).sort())
    .toEqual(["1X", "X2"]);
  expect(best).toMatchObject({type: "Straight Win", stakeEligible: true, actualMarketOdds: 1.2});
  const {teamStatistics, modelWeights} = best.recommendation;
  expect(teamStatistics[0]).toMatchObject({total: 20, successRate: 100});
  expect(teamStatistics[0].wilsonLowerBound).toBeCloseTo(100 / (1 + 1.96 ** 2 / 20));
  expect(teamStatistics[1]).toMatchObject({total: 0, successRate: null, wilsonLowerBound: null});
  expect(modelWeights).toEqual([1, 0, 0]);
});

test("all live market components ignore same-day and future fixture scores", () => {
  const sameDay = {...result(25, "A", "B", 0, 9), DATE: "25-Dec", BET_ID: "2026/12/24 - 001"};
  expect(evaluate([...twenty, sameDay, result(26, "A", "B", 0, 9)])).toEqual(evaluate(twenty));
});

test("results-only replay retains all candidates and measures fixture coverage separately", () => {
  const target = {...result(25, "A", "B"), ODDS1: 1.2, HOME_TEAM_GAMES_PLAYED: 10, LAST_5_WINS_HOME: 5};
  const short = {...target, DATE: "25-Dec", BET_ID: "2026/12/24 - 123"};
  const report = replayRecommendationEngine([...twenty, target, short], {
    modelVersion: "v2-test", holdoutStart: "2026-12-25",
  });
  const holdout = report.candidateEvents.filter(event => event.holdout);
  expect(report.holdout.fixtures).toBe(1);
  expect(report.candidateHoldout).toMatchObject({fixtures: 1, candidateRows: 13, correlated: true, wilson95: null});
  expect(holdout.find(event => event.marketKey === "SW" && event.selection === "A"))
    .toMatchObject({correct: true, marketEligible: true, stakeEligible: false, rejectionIds: ["straight-win-odds"]});
  expect(report.rejectedByMarket.SW.scoredFixtures).toBe(1);
  expect(report.inputAvailability).toMatchObject({originalOdds: false, originalStandings: false, originalForm: false});
});

test("an upstream Avoid rejects every candidate without erasing the evidence", () => {
  const {best, ranked} = evaluate(twenty, {...fixture, ODDS1: 1.2, recommendation: "Avoid (missing data)"});
  expect(best.recommendation.bet).toBe("AVOID");
  expect(ranked).toHaveLength(13);
  expect(ranked.every(candidate => candidate.stakeEligible === false)).toBe(true);
  const home = ranked.find(candidate => candidate.type === "Straight Win" && candidate.teamForBet === "A");
  expect(home.recommendation.historicalSuccessRate).toBe(100);
});
