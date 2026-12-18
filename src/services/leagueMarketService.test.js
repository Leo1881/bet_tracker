import {buildHistoricalMatchHistory} from "./historicalMatchService";
import {evaluateFixtureRecommendations} from "./recommendationEngineService";
import {applyLeagueMarkets} from "./leagueMarketService";
import {selectBest} from "./finalSelectionService";

const bet = {DATE:"2026-02-01", COUNTRY:"England", LEAGUE:"Premier League",
  HOME_TEAM:"A", AWAY_TEAM:"B", ODDS1:1.25, BET_TYPE:"Win", BET_SELECTION:"Home Win"};
const rows = (total, wins) => Array.from({length:total}, (_,i) => ({
  ...bet, DATE:"2026-01-" + String(i+1).padStart(2,"0"), RESULT:i<wins?"Win":"Loss", HOME_SCORE:i<wins?2:0, AWAY_SCORE:0
}));
const card = (marketKey="SW", score=78, teamForBet="A") => ({
  marketKey, teamForBet, stakeEligible:score>=70, adjustedScore:score>=70?score:0,
  recommendation:{modelScore:score, bet:teamForBet}
});
const review = (history,cards=[card()]) => applyLeagueMarkets(cards,
  buildHistoricalMatchHistory(history).matches, bet);

test.each([[19,19,0,false],[20,18,3,false],[20,17,0,false],[9,5,0,false],
  [10,7,0,false],[10,6,0,true]])("thresholds for %i bets and %i wins", (n,w,bonus,warning)=>{
  const [result] = review(rows(n,w));
  expect(result.leagueMarket).toMatchObject({bonus, warning, proposed:true, drawLosses:n-w});
  expect(result.adjustedScore).toBe(78+bonus);
  expect(result.recommendation.modelScore).toBe(78);
});

test("league ranking can flip a close result without promoting rejected picks",()=>{
  const [home, other, rejected] = review(rows(20,18),[card(),card("Over 1.5",80),card("SW",69)]);
  expect(selectBest([home,other],bet).best.marketKey).toBe("SW");
  expect(rejected.stakeEligible).toBe(false);
  expect(rejected.adjustedScore).toBe(0);
  expect(rejected.leagueMarket.bonus).toBe(0);
});

test("separate markets count once per fixture and exclude unrelated or unreliable results",()=>{
  const source=rows(10,6);
  const more = (BET_TYPE,BET_SELECTION)=>source.map(r=>({...r,BET_TYPE,BET_SELECTION}));
  const history=[...source,...source,...more("Double Chance","1 X"),...more("Over/Under","Over 1.5"),
    ...more("Win","Away Win"),...source.map(r=>({...r,COUNTRY:"Other"})),
    ...source.map(r=>({...r,LEAGUE:"Other"})),{...bet,DATE:"2026-01-12",HOME_SCORE:1,AWAY_SCORE:0,RESULT:"Void"},
    ...[1,2].map(HOME_SCORE=>({...bet,DATE:"2026-01-13",RESULT:"Win",HOME_SCORE,AWAY_SCORE:0}))];
  const rec=review(history,[card(),card("SW",80,"B"),card("1X"),card("X2"),card("Over 1.5"),card("Over 2.5")]);
  expect(rec.map(c=>c.leagueMarket?.wins)).toEqual([6,0,10,undefined,6,undefined]);
  expect(rec[0].leagueMarket.total).toBe(10);
});

test("live and replay calculations exclude dates on or after their cutoff",()=>{
  const history=buildHistoricalMatchHistory([...rows(20,20),{...bet,RESULT:"Win",HOME_SCORE:1,AWAY_SCORE:0}]).matches;
  const home = day=>evaluateFixtureRecommendations(history,bet,undefined,day).ranked
    .find(c=>c.marketKey==="SW" && c.teamForBet==="A");
  expect(home("2026-01-20").leagueMarket).toMatchObject({total:19,bonus:0});
  expect(home().leagueMarket).toMatchObject({total:20,bonus:3});
});
