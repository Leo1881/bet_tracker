import { buildHistoricalMatchHistory } from "./historicalMatchService";
import { getStraightWinHistory } from "./straightWinHistoryService";
const row = (date, home, away, h, a, type = "Win") => ({ DATE: "2026-01-" + String(date).padStart(2, "0"), COUNTRY: "X", LEAGUE: "Y", HOME_TEAM: home, AWAY_TEAM: away, HOME_SCORE: h, AWAY_SCORE: a, BET_TYPE: type, RESULT: "Loss" });
test("counts actual wins across markets, deduplicates and treats draws as non-wins", () => {
  const {matches} = buildHistoricalMatchHistory([row("1","A","B",2,0,"Double Chance"),row("1","A","B",2,0),row("2","A","B",0,0),row("3","A","B",0,1,"Over/Under")]);
  expect(getStraightWinHistory(matches,"A","X","Y","home")).toEqual({wins:1,total:3});
  expect(getStraightWinHistory(matches,"B","X","Y","away")).toEqual({wins:1,total:3});
});
test("fallback counts wins from the team's actual venue", () => {
  const {matches} = buildHistoricalMatchHistory([row("1","B","A",0,2),row("2","B","A",1,1)]);
  expect(getStraightWinHistory(matches,"A","X","Y","home")).toEqual({wins:1,total:2});
});
test("supplements sparse competition history with other competitions", () => {
  const {matches} = buildHistoricalMatchHistory([row("1","A","B",0,1),row("2","B","A",0,2),{...row("3","A","B",2,0),LEAGUE:"Z"}]);
  expect(getStraightWinHistory(matches,"A","X","Y","home")).toEqual({wins:2,total:3});
});


test("seven venue fixtures retain priority",()=>{const {matches}=buildHistoricalMatchHistory([...Array.from({length:7},(_,i)=>row(String(i+1),"A","B",0,1)),{...row("8","A","B",2,0),LEAGUE:"Z"}]);expect(getStraightWinHistory(matches,"A","X","Y","home")).toEqual({wins:0,total:7});});
test("four cup fixtures expand to preferred sample",()=>{const {matches}=buildHistoricalMatchHistory(Array.from({length:8},(_,i)=>({...row(String(i+1),"A","B",2,0),LEAGUE:i<4?"Y":"Z"})));expect(getStraightWinHistory(matches,"A","X","Y","home")).toEqual({wins:8,total:8});});
