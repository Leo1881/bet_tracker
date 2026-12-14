import {explainPick, formRecord} from "./pickExplanation";

const fixture = {home_team:"Alpha", away_team:"Beta", proposedBetLabel:"Win – Home Win",
  proposedBetVerdict:{category:"Compatible selection"}, recentFormData:{homeWins:4, homeDraws:1}};
function explain(type, bet, candidates = []) {
  return explainPick(fixture,{type,recommendation:{bet, modelScore:75}}, candidates);
}

test.each([
  ["Straight Win","Alpha","A draw or a win for Beta"],
  ["Double Chance","Alpha or Draw","A win for Beta"],
  ["Double Chance","Beta or Draw","A win for Alpha"],
  ["Double Chance 12","Home or Away","Any draw"],
  ["Over/Under","OVER 1.5","1 or fewer goals"],
  ["Over/Under","UNDER 4.5","5 or more goals"],
])("%s explains the losing outcome for %s", (type, bet, text) => {
  expect(explain(type, bet).sections[2][1]).toContain(text);
});

test("explains why a higher-scoring alternative failed", () => {
  const alternative = {recommendation:{bet:"OVER 1.5", modelScore:79}, stakeEligible:false,
    eligibilityReasons:["Historical Wilson lower bound is below 60%"]};
  expect(explain("Double Chance","Alpha or Draw",[alternative]).sections[0][1]).toContain("OVER 1.5 scored higher");
  expect(explain("None","AVOID",[alternative]).sections[0][1]).toContain("too uncertain");
});

test("absent form is never presented as an unbeaten run", () => {
  expect(formRecord(null,"away").total).toBe(0);
  expect(explain("Double Chance","Beta or Draw").sections[0][1]).not.toContain("unbeaten");
});
