import {teamEvidence,fixtureEvidence} from "./teamEvidenceService";
const row=(league,home="Bayern",away="Opponent",country="Germany")=>({LEAGUE:league,COUNTRY:country,HOME_TEAM:home,AWAY_TEAM:away});
test("uses sufficient exact competition evidence",()=>{
 const rows=[row("Cup"),row("Cup"),row("Cup"),row("League")];
 expect(teamEvidence(rows,"Bayern","Germany","Cup",3,"home").rows).toHaveLength(3);
});
test("supplements sparse cup history with domestic history",()=>{
 const rows=[row("Cup"),row("League"),row("League")];
 const e=teamEvidence(rows,"Bayern","Germany","Cup",3,"home");
 expect(e.rows).toHaveLength(3);expect(e.fallback).toBe(true);
});
test("international competition can access domestic history",()=>{
 const rows=[row("League"),row("League"),row("League")];
 expect(teamEvidence(rows,"Bayern","Europe","Champions League").rows).toHaveLength(3);
});
test("unknown teams do not borrow unrelated history",()=>{
 expect(teamEvidence([row("League")],"Unknown","Germany","Cup").rows).toHaveLength(0);
});
test("shared fixture is counted once",()=>{
 const rows=[row("League","Bayern","Opponent")];
 expect(fixtureEvidence(rows,{HOME_TEAM:"Bayern",AWAY_TEAM:"Opponent",COUNTRY:"Germany",LEAGUE:"Cup"}).combined).toHaveLength(1);
});
