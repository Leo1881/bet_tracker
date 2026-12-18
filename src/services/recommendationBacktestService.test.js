import {replayRecommendations} from "./recommendationBacktestService";
const row=(DATE,HOME_TEAM="A",AWAY_TEAM="B")=>({DATE,COUNTRY:"X",LEAGUE:"L",HOME_TEAM,AWAY_TEAM,RESULT:"Win", HOME_SCORE:2,AWAY_SCORE:0});
const pick=(type,bet,confidence,stakeEligible)=>({type,stakeEligible,recommendation:{bet,confidence,eligible:stakeEligible}});
const options={modelVersion:"test",holdoutStart:"2026-12-02"};
test("scores rejected candidates separately and excludes same-day and future results",()=>{
 const rows=[row("2026-12-01"),row("2026-12-02"),row("2026-12-02","C","D"),row("2026-12-03")];
 const replay=replayRecommendations(rows,(prior,fixture)=>{
  expect(prior.every(p=>p.DATE<fixture.DATE)).toBe(true);
  expect(fixture.HOME_SCORE).toBeUndefined();
  expect(fixture.ODDS1).toBeUndefined();
  const selected=pick("Straight Win",fixture.HOME_TEAM,80,true);
  return {selected,candidates:[selected,pick("Over/Under","OVER 2.5",64,false)]};
 },options);
 expect(replay.holdout.sampleSize).toBe(3);
 expect(replay.candidateHoldout.sampleSize).toBe(6);
 expect(replay.candidateByMarketScore["over 2.5:60"].accuracy).toBe(0);
 expect(replay.candidateByMarketScore["SW:80"].accuracy).toBe(1);
 expect(replay.candidateByMarketScore["SW:80"].wilson95[0]).toBeLessThan(1);
 expect(replay.inputAvailability.originalOdds).toBe(false);
});
test("legacy single prediction remains supported",()=>{
 const replay=replayRecommendations([row("2026-12-02")],()=>pick("Double Chance","A or Draw",100,true),options);
 expect(replay.holdout.accuracy).toBe(1);
 expect(replay.byScore["90"].sampleSize).toBe(1);
 expect(replay.inputAvailability.explicitCandidateFixtures).toBe(0);
});
test("unrecognized selections are not counted as losses",()=>{
 const replay=replayRecommendations([row("2026-12-02")],()=>pick("Double Chance","Unknown or Draw",80,true),options);
 expect(replay.holdout.sampleSize).toBe(0);
 expect(replay.holdout.wilson95).toBeNull();
});
