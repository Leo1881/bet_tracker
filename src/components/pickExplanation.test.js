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
  expect(explain("None","AVOID",[alternative]).sections[0][1]).toContain("No separate rejection reason");
});

test("absent form is never presented as an unbeaten run", () => {
  expect(formRecord(null,"away").total).toBe(0);
  expect(explain("Double Chance","Beta or Draw").sections[0][1]).not.toContain("unbeaten");
});

test.each([
  ["Double Chance", "X 2", "Beta or Draw"],
  ["Over/Under", "Under 4.5", "UNDER 4.5"],
  ["Win", "Home Win", "Alpha to win"],
  ["Win", "Draw", "No separate rejection reason"],
])("AVOID matches %s / %s without using the first rejection", (BET_TYPE, BET_SELECTION, expected) => {
  const candidates = [["Double Chance","Alpha or Draw"],["Double Chance","Beta or Draw"],
    ["Straight Win","Alpha"],["Over/Under","UNDER 4.5"]].map(([type,bet]) =>
      ({type, stakeEligible:false, recommendation:{bet,modelScore:62}}));
  const result = explainPick({...fixture, proposedSelection:{BET_TYPE,BET_SELECTION}},
    {recommendation:{bet:"AVOID"}}, candidates);
  expect(result.sections[0][1]).toContain(expected);
  expect(result.sections[0][1]).not.toContain("Alpha or Draw");
});
