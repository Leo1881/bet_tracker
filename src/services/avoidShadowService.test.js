import {avoidShadow} from "./avoidShadowService";
import {evaluateFixtureRecommendations} from "./recommendationEngineService";

const avoid = {recommendation: {bet: "AVOID"}};
const odds = {ODDS1: "11", ODDS2: "1.18", ODDSX: "5.6"};
function candidate(marketKey, modelScore, history = false) {
  return {
    marketKey, minimumScore: 70, stakeEligible: false,
    rejectionDetails: [history ? {id:"market", reason:"Fewer than three historical fixtures"} : {id:"model-score"}],
    recommendation: {modelScore, eligible: !history, totalBets: history ? 0 : 8, bet: marketKey},
  };
}
const pick = (...cards) => avoidShadow(avoid, cards, odds).pick;
const a = candidate("X2", 88.14, true);
const b = candidate("12", 67.53);

test("A takes priority in either order and never replaces a live recommendation", () => {
  expect(pick(a,b)).toMatchObject({rule:"A", market:"X2"});
  expect(pick(b,a)).toEqual(pick(a,b));
  expect(avoidShadow({recommendation:{bet:"1X"}}, [a,b], odds)).toBeNull();
});

test("A requires the selected favourite and only insufficient history", () => {
  const home = candidate("1X",70,true);
  expect(avoidShadow(avoid,[home],{ODDS1:1.3,ODDSX:5,ODDS2:9}).pick.rule).toBe("A");
  expect(pick(home, candidate("12",80,true), candidate("X2",69.99,true))).toBeNull();
  for (const changes of [{ODDS2:1.301},{ODDS1:1.18},{ODDSX:null},{ODDS2:1}]) {
    expect(avoidShadow(avoid,[a],{...odds,...changes}).pick).toBeNull();
  }
  expect(pick({...a,recommendation:{...a.recommendation,totalBets:3}})).toBeNull();
});

test("Restricted B uses raw DC scores and includes the exact three-point boundary", () => {
  expect(pick(candidate("X2",67))).toMatchObject({rule:"Restricted B", gap:3});
  expect(pick(b,candidate("1X",67.531)).market).toBe("1X");
  expect(pick(candidate("12",66.999),candidate("1X",70),candidate("Under 4.5",69))).toBeNull();
});

test.each([a,b])("additional blockers prevent shadow selection", card => {
  expect(pick({...card,rejectionDetails:[...card.rejectionDetails,{id:"upstream-avoid"}]})).toBeNull();
  expect(pick({...card,stakeEligible:true})).toBeNull();
});

test("real engine with no history keeps live AVOID and records only a shadow X2", () => {
  const fixture = {...odds, HOME_TEAM:"Gent", AWAY_TEAM:"Brugge", COUNTRY:"Belgium",
    LEAGUE:"Super League Woman", TEAM_CATEGORY:"Women", DATE:"2026-12-19",
    HOME_TEAM_POSITION_NUMBER:8, AWAY_TEAM_POSITION_NUMBER:2, TOTAL_TEAMS_IN_LEAGUE:8,
    HOME_TEAM_GAMES_PLAYED:11, AWAY_TEAM_GAMES_PLAYED:11,
    HOME_TEAM_POINTS_FROM_TOP:27, AWAY_TEAM_POINTS_FROM_TOP:6,
    HOME_TEAM_POINTS_FROM_BOTTOM:0, AWAY_TEAM_POINTS_FROM_BOTTOM:21};
  for (const [i, result] of [..."LWWDW"].entries()) {
    fixture[`LAST_${i+1}_RESULT_AWAY`] = result;
    fixture[`LAST_${i+1}_RESULT_HOME`] = "LLWLL"[i];
  }
  const result = evaluateFixtureRecommendations([],fixture);
  const before = JSON.stringify(result);
  expect(result.best.recommendation.bet).toBe("AVOID");
  expect(avoidShadow(result.best,result.ranked,fixture).pick).toMatchObject({rule:"A",market:"X2"});
  expect(JSON.stringify(result)).toEqual(before);
});
