import {analyzeHoldout, scoreAuc} from "./recommendationResearchService";

test("AUC counts score ties as half a concordant pair", () => {
  const rows = [{score: 90, correct: true}, {score: 80, correct: true},
    {score: 80, correct: false}, {score: 70, correct: false}];
  expect(scoreAuc(rows, row => row.score)).toBe(0.875);
  expect(scoreAuc(rows.slice(0, 2), row => row.score)).toBeNull();
});

const candidate = (index, marketKey, score, correct, overrides = {}) => ({
  fixtureKey: JSON.stringify(["2026-09-01", "Country", "League " + index, "Home", "Away"]),
  holdout: true, marketKey, score, correct, stakeEligible: true, marketEligible: true,
  ticketReady: true, risk: "Medium", evidenceRisk: "Medium", rejectionIds: [], ...overrides,
});

test("pairs the primary with the first eligible alternative and excludes rejected candidates", () => {
  const rows = [
    candidate(1, "1X", 90, false, {chosen: true, ticketReady: false}),
    candidate(1, "X2", 89, true, {stakeEligible: false, ticketReady: false}),
    candidate(1, "12", 88, true), candidate(1, "under 4.5", 87, true),
    candidate(2, "1X", 90, true, {chosen: true}),
    candidate(2, "12", 88, false),
  ];
  const {rankings, evidenceRisk} = analyzeHoldout({candidateEvents: rows}, {iterations: 10});
  expect(rankings.runnerUp).toMatchObject({pairs: 2, primaryOnly: 1, alternativeOnly: 1, difference: 0});
  expect(rankings.allAlternatives.pairs).toBe(3);
  expect(rankings.fixturesWithWinningAlternativeWhenPrimaryWrong).toBe(1);
  expect(rankings.runnerUp.byGap["1–<3"].pairs).toBe(2);
  expect(rankings.exploratoryTicketReadyFirst.difference).toBe(-0.5);
  expect(evidenceRisk["X2 | Rejected | Medium"].assessed).toBe(1);
});

test("draw comparison keeps the competition multiplier fixed in the no-penalty counterfactual", () => {
  const candidateRows = Array.from({length: 12}, (_, index) => {
    const correct = index < 6;
    return candidate(index, "12", 85, correct, {chosen: true, sample: 12, drawAdjustment: {
      beforePenalty: correct ? 80 : 85, afterDrawPenalty: correct ? 80 : 75,
      afterPenalty: correct ? 76 : 75, fallbackMultiplier: correct ? 0.95 : 1,
      penalty: correct ? 0 : 0.12,
    }});
  });
  const report = analyzeHoldout({candidateEvents: candidateRows}, {iterations: 20});
  expect(report.dc12.values).toEqual([0, 1, 1, 0, 1, 1]);
  expect(report.dc12.competitionBootstrap.blocks).toBe(12);
  expect(report.dc12.fixtureBootstrap.intervals[5]).toEqual([1, 1]);
  expect(report.dc12.bySample["7–19"].assessed).toBe(12);
});
