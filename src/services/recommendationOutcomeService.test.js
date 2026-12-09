import { evaluateRecommendationOutcome as evaluate } from "./recommendationOutcomeService";
const row = (h,a,result="Win") => ({HOME_SCORE:h,AWAY_SCORE:a,HOME_TEAM:"Alpha",AWAY_TEAM:"Beta",RESULT:result});
test("straight wins use scores independently of user result",()=>{
 expect(evaluate("Home Win",row(0,2))).toBe(false);
 expect(evaluate("Away Win",row(0,2,"Loss"))).toBe(true);
});
test("double chance distinguishes all three selections",()=>{
 expect(evaluate("1X",row(0,0))).toBe(true);
 expect(evaluate("X2",row(2,0))).toBe(false);
 expect(evaluate("12",row(0,0))).toBe(false);
 expect(evaluate("12",row(0,1))).toBe(true);
});
test("totals preserve decimal lines and zero scores",()=>{
 expect(evaluate("Under 2.5",row(2,0))).toBe(true);
 expect(evaluate("Over 2.5",row(2,0))).toBe(false);
 expect(evaluate("Over 1,5",row(2,0))).toBe(true);
});
test("team names and team or draw are supported",()=>{
 expect(evaluate("Alpha",row(1,0))).toBe(true);
 expect(evaluate("Beta or Draw",row(0,0))).toBe(true);
});
test("unevaluable outcomes are null rather than losses",()=>{
 expect(evaluate("AVOID",row(0,0))).toBeNull();
 expect(evaluate("Unknown",row(0,0))).toBeNull();
 expect(evaluate("Home Win",row("",0))).toBeNull();
 expect(evaluate("Over 2",row(2,0))).toBeNull();
});

test("recommendations API actual score fields are supported", () => {
  expect(evaluate("Away Win", {actual_home_score: 0, actual_away_score: 2, actual_result: "Loss"})).toBe(true);
  expect(evaluate("Over 1.5", {actual_home_score: 0, actual_away_score: 0})).toBe(false);
  expect(evaluate("Home Win", {actual_home_score: null, actual_away_score: 0})).toBeNull();
});
