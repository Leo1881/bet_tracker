import { buildHistoricalMatchHistory } from "./historicalMatchService";
import { evaluateFixtureRecommendations, evaluateBaseline } from "./recommendationEngineService";
import { replayRecommendationEngine } from "./recommendationBacktestService";

const fixture = {DATE: "2026-12-25", COUNTRY: "X", LEAGUE: "Cup", HOME_TEAM: "A", AWAY_TEAM: "B"};
const result = (day, home = "A", away = "C", homeScore = 2, awayScore = 0) => ({
  ...fixture, DATE: "2026-12-" + String(day).padStart(2, "0"), HOME_TEAM: home, AWAY_TEAM: away,
  RESULT:"Win", HOME_SCORE: homeScore, AWAY_SCORE: awayScore,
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

test("blacklist warnings follow the selected team or the fixture for two-team markets", () => {
  const {ranked} = evaluateFixtureRecommendations(buildHistoricalMatchHistory(twenty).matches, fixture, team => team === "A");
  expect(ranked).toHaveLength(13);
  for (const card of ranked) {
    const warning = card.informationalWarnings.find(item => item.id === "blacklist");
    const expected = card.teamForBet === "B" ? undefined :
      card.teamForBet ? "Blacklist applies to the selected team, A" : "Blacklist applies to a team in this two-team market";
    expect(warning?.reason).toBe(expected);
    expect(card.rejectionDetails.map(reason => reason.id)).not.toContain("blacklist");
  }
});

test("totals report independent gate failures without repeating the model breakdown", () => {
  const {ranked} = evaluate([result(1, "A", "B", 0, 0)]);
  const over = ranked.find(card => card.marketKey === "Over 1.5");
  expect(over.marketReasons.map(reason => reason.id)).toEqual(["over-15-scoring", "historical-minimum", "wilson-minimum"]);
  expect(over.selectionRejections.map(reason => reason.id)).toEqual(["model-score"]);
  expect(over.eligibilityReasons.join(" ")).not.toContain("scores:");
});

test("contextual form and standings do not bypass historical or final selection gates", () => {
  const standings = {TOTAL_TEAMS_IN_LEAGUE: 10, HOME_TEAM_POSITION_NUMBER: 2, AWAY_TEAM_POSITION_NUMBER: 7,
    HOME_TEAM_GAMES_PLAYED: 10, AWAY_TEAM_GAMES_PLAYED: 10, HOME_TEAM_POINTS_FROM_TOP: 2,
    AWAY_TEAM_POINTS_FROM_TOP: 12, HOME_TEAM_POINTS_FROM_BOTTOM: 15, AWAY_TEAM_POINTS_FROM_BOTTOM: 5};
  const awayHistory = Array.from({length: 10}, (_, index) => result(index + 1, "C", "B", 2, 0));
  const {ranked} = evaluate(awayHistory, {...fixture,...standings,ODDS1: 1.2,LAST_5_WINS_HOME: 5});
  for (const kind of ["SW", "1X"]) {
    const card = ranked.find(item => item.marketKey === kind && item.teamForBet === "A");
    expect(card.recommendation).toMatchObject({scoreEvidence: "Context-only", eligible: false,
      opponentEvidence: {weight: 0.15, historyWeight: 0, effectiveWeight: 0}});
    expect(card.recommendation.modelScore).toBeGreaterThan(70);
    expect(card.stakeEligible).toBe(false);
  }
});

test.each([
  ["missing", []],
  ["all wins", twenty],
  ["all draws", twenty.map(row => ({...row, HOME_SCORE: 0, AWAY_SCORE: 0}))],
])("all 13 market scores are finite and within range with %s history", (_, matches) => {
  const {ranked} = evaluate(matches);
  const scores = ranked.map(card => card.recommendation.modelScore);
  expect(scores).toHaveLength(13);
  expect(scores.every(score => Number.isFinite(score) && score >= 0 && score <= 100)).toBe(true);
});

function zeroHitOpponentCandidate() {
  const opponentHistory = Array.from({length: 15}, (_, i) => result(i + 1, "A", "C", 2, 0));
  const awayHistory = Array.from({length: 4}, (_, i) => result(i + 16, "D", "B", 2, 0));
  const {ranked} = evaluate([...opponentHistory, ...awayHistory]);
  return ranked.find(card => card.type === "Straight Win" && card.teamForBet === "B");
}

test("zero-hit opponent evidence leaves the away Straight Win candidate ineligible and High risk", () => {
  const candidate = zeroHitOpponentCandidate();
  expect(candidate).toMatchObject({
    riskLevel: "High", stakeEligible: false, actualMarketOdds: null,
    recommendation: {
      eligible: false, totalBets: 4, winRate: 0,
      opponentEvidence: {hits: 0, total: 15, effectiveWeight: 0.15},
    },
  });
  expect(candidate.recommendation.modelScore).toBeCloseTo(0, 14);
});

test("BV02: the model returns exactly zero at the Wilson zero-hit boundary", () => {
  const {recommendation} = zeroHitOpponentCandidate();
  expect(recommendation.opponentEvidence.support).toBe(0);
  expect(recommendation.modelScore).toBe(0);
});

test("favourite cover becomes primary above 12 in the live ranking", () => {
  const original = "12";
  const rows = twenty.map((row, i) => i === 0 ? result(1, "A", "C", 0, 1)
    : row);
  const {best, ranked} = evaluate(rows, {...fixture, ODDS1: 1.5, ODDS2: 5});
  expect(best.marketKey).toBe("1X");
  expect(best.rankingChange?.originalMarket).toBe(original);
  expect(ranked.filter(card => card.stakeEligible).slice(0, 2).map(card => card.marketKey))
    .toEqual(["1X", original]);
});

const cupFixture = {...fixture, TOTAL_TEAMS_IN_LEAGUE:"Cup", HOME_LEAGUE_TIER:"1",
  AWAY_LEAGUE_TIER:"3", ODDS1:1.2, ODDSX:6, ODDS2:12};
const cupHistory = [result(1), result(2), result(3), result(4), result(5,"A","C",0,1)];

test("cup review preserves minimum history and upstream exclusions", () => {
  const short = evaluate(cupHistory.slice(0,2), cupFixture);
  expect(short.ranked.find(c => c.marketKey === "1X").stakeEligible).toBe(false);
  expect(evaluate(cupHistory,{...cupFixture,recommendation:"Avoid"}).best.type).toBe("None");
  expect(short.ranked.some(c => c.recommendation.cupReview?.applied)).toBe(false);
});

test("both favourite markets receive tier scores even with an eligible winner", () => {
  const baseline = evaluate(twenty,{...cupFixture,HOME_LEAGUE_TIER:null});
  expect(baseline.best.stakeEligible).toBe(true);
  const {ranked} = evaluate(twenty,cupFixture);
  const reviewed = ranked.filter(c => c.recommendation.cupReview?.applied);
  expect(reviewed.map(c => c.marketKey).sort()).toEqual(["1X","SW"]);
  for (const card of reviewed) {
    const prior = baseline.ranked.find(c => c.type === card.type && c.teamForBet === "A");
    expect(card.recommendation.cupReview.original).toBe(prior.recommendation.modelScore);
    expect(card.recommendation.modelScore).toBeCloseTo((prior.recommendation.modelScore + 92) / 2);
  }
});

test("strong domestic cup review respects competition, tiers and odds", () => {
  const run = changes => evaluate(cupHistory,{...cupFixture,...changes});
  expect(run({HOME_LEAGUE_TIER:null}).best.type).toBe("None");
  expect(run({}).best).toMatchObject({stakeEligible:true,recommendation:{cupReview:{applied:true}}});
  for (const changes of [{ODDS1:1.21},{AWAY_LEAGUE_TIER:2},{COUNTRY:"International"},
    {LEAGUE:"Premier League"},{LEAGUE:"World Cup"},{TOTAL_TEAMS_IN_LEAGUE:20},
    {HOME_LEAGUE_TIER:4},{AWAY_LEAGUE_TIER:"?"}]) {
    expect(run(changes).ranked.some(c => c.recommendation.cupReview)).toBe(false);
  }
});

test("all markets isolate same-name sides by category before league and team fallback", () => {
  const women = twenty.map(row => ({...row, TEAM_CATEGORY:"Women"}));
  const others = ["Men","U19","Reserve",undefined].flatMap(TEAM_CATEGORY =>
    twenty.map(row => ({...row, TEAM_CATEGORY, AWAY_SCORE:7})));
  const target = {...fixture, TEAM_CATEGORY:"Women", ODDS1:1.2};
  expect(evaluate([...others, ...women], target)).toEqual(evaluate(women, target));
  expect(evaluate(others, target)).toEqual(evaluate([], target));
  expect(evaluate(women, target).best.recommendation.teamStatistics[0].total).toBe(20);
});

test("Hybrid 10 promotes eligible home cover above Over 1.5 in the live engine", () => {
  const rows = Array.from({length:14}, (_,i) =>
    result(i+1, i%2 ? "A":"C", i%2 ? "C":"B", i<3 ? 1:4, i===0 ? 4:0));
  const {best,ranked} = evaluate(rows,{...fixture,ODDS1:1.2,ODDS2:10,ODDSX:5});
  expect(best.rankingChange).toMatchObject({
    rule:"hybrid10-reconstructed", originalMarket:"Over 1.5", promotedMarket:"1X",
  });
  expect(ranked[0]).toBe(best);
  expect(ranked[1].marketKey).toBe("Over 1.5");
  expect(ranked.filter(card => card.marketKey === "1X")).toHaveLength(1);
});

test("Under markets retain evidence but cannot enter any live tier", () => {
  const rows = twenty.map((row,i) => i === 0 ? result(1,"A","C",0,1)
    : i === 1 ? result(2,"A","C",2,2) : row);
  const bet = {...fixture, ODDS1:1.5, ODDS2:5};
  const prior = evaluateBaseline(buildHistoricalMatchHistory(rows).matches,bet);
  expect(prior.best.rankingChange.originalMarket).toBe("Under 4.5");
  const live = evaluate(rows,bet);
  expect(live.engineVersion).toBe("recommendation-v7@hybrid10-rule-a");
  const unders = live.ranked.filter(card => card.marketKey.startsWith("Under"));
  expect(unders).toHaveLength(4);
  for (const card of unders) {
    expect(card.stakeEligible).toBe(false);
    expect(card.recommendation.eligible).toBe(false);
    expect(card.rejectionDetails.map(reason => reason.id)).toContain("under-analysis-only");
    const previous = prior.ranked.find(c => c.marketKey === card.marketKey);
    for (const field of ["modelScore","successRate","wilsonWinRate","totalGames","hits"]) {
      expect(card.recommendation[field]).toEqual(previous.recommendation[field]);
    }
  }
  expect(live.best.stakeEligible).toBe(true);
  expect(live.best.marketKey).not.toMatch(/^Under/);
  expect(live.overUnderRecommendation.bet).not.toMatch(/^UNDER/);
});

test("removing Under promotes the next qualifying Home or Away pick", () => {
  const rows = twenty.map((_,i) => result(i+1,"A","B",i%2===0?1:0,i%2===0?0:1));
  const prior = evaluateBaseline(buildHistoricalMatchHistory(rows).matches,fixture);
  expect(prior.best.marketKey).toMatch(/^Under/);
  expect(evaluate(rows).best.marketKey).toBe("12");
});

test("Under-only qualifying evidence yields AVOID while retaining all 13 candidates", () => {
  const rows = twenty.map((_,i) => result(i+1,"A","B",i%3===0?1:0,i%3===1?1:0));
  const prior = evaluateBaseline(buildHistoricalMatchHistory(rows).matches,fixture);
  expect(prior.best.marketKey).toMatch(/^Under/);
  const live = evaluate(rows);
  expect(live.best.recommendation.bet).toBe("AVOID");
  expect(live.ranked).toHaveLength(13);
  expect(live.ranked.some(c => c.stakeEligible)).toBe(false);
});

describe("Hybrid 10 implied draw limit", () => {
  const league = buildHistoricalMatchHistory(twenty.map((_,i) => result(i+1,"C","D",1,0))).matches;
  const odds = {...fixture, ODDS1:2, ODDS2:2, ODDSX:4};
  test.each([[4,true],[3.99,true],[4.01,false],[undefined,false],[1,false]])(
    "draw price %s with equal win prices", (ODDSX,blocked) => {
      const bet = {...odds, ODDSX};
      const live = evaluateFixtureRecommendations(league,bet);
      const card = live.ranked.find(c=>c.marketKey==="12");
      expect(card.stakeEligible).toBe(!blocked);
      expect(card.marketReasons.some(r=>r.id==="implied-draw")).toBe(blocked);
      expect(live.best.recommendation.bet).toBe(blocked ? "AVOID" : "Home or Away");
      expect(evaluateBaseline(league,bet).best.marketKey).toBe("12");
    });
  test("retains eligible alternatives when 12 is blocked", () => {
    const live = evaluate(twenty, odds);
    expect(live.ranked.find(c=>c.marketKey==="12").stakeEligible).toBe(false);
    expect(live.best.stakeEligible).toBe(true);
    expect(live.best.marketKey).not.toBe("12");
  });
});

test("live Rule A recovers only an otherwise avoided favourite at the price limit",()=>{
  const bet={...fixture,LEAGUE:"Liga",ODDS1:1.30,ODDS2:7,ODDSX:5};
  for(let i=1;i<=5;i++){
    bet[`LAST_${i}_RESULT_HOME`]="W";
    bet[`LAST_${i}_RESULT_AWAY`]="L";
  }
  expect(evaluate([], {...bet,ODDS1:1.31}).best.recommendation.bet).toBe("AVOID");
  expect(evaluate([], {...bet,recommendation:"Avoid"}).best.recommendation.bet).toBe("AVOID");
  const live=evaluate([],bet);
  expect(live.best).toMatchObject({marketKey:"1X",rankingChange:{rule:"avoid-rule-a"},
    recommendation:{bet:"A or Draw",totalBets:0}});
  expect(live.ranked.filter(c=>c.stakeEligible)).toEqual([live.best]);
});
