import {evaluateOverUnder} from "./overUnderService";
import {buildHistoricalMatchHistory} from "./historicalMatchService";
const bet={HOME_TEAM:"A",AWAY_TEAM:"B",COUNTRY:"X",LEAGUE:"Y",DATE:"2026-11-30"};
const row=(i,h="A",a="B",hs=1,as=1)=>({DATE:"2026-11-"+String(i).padStart(2,"0"),HOME_TEAM:h,AWAY_TEAM:a,RESULT: "Win", HOME_SCORE:hs,AWAY_SCORE:as,COUNTRY:"X",LEAGUE:"Y"});
const run=rows=>evaluateOverUnder(buildHistoricalMatchHistory(rows).matches,bet,(w,n)=>w/n);
const seven=Array.from({length:7},(_,i)=>row(i+1));
test("deduplicates before scoring and retains eight lines",()=>{const r=run([...seven,seven[0]]);expect(r.total).toBe(7);expect(r.candidates).toHaveLength(8);expect(r.home.scored).toBe(1);});
test("mandatory rejection despite perfect over rate",()=>{const c=run(seven).candidates[0];expect(c.successRate).toBe(100);expect(c.eligible).toBe(false);expect(c.mandatoryRejected).toBe(true);});
test("zero goals are valid",()=>{const r=run([row(1,"A","B",0,0)]);expect(r.home.scored).toBe(0);expect(r.avgGoals).toBe(0);});
test("missing is not zero",()=>expect(run([row(1,"A","C",2,0)]).away.scored).toBeNull());
test("scored and conceded separated",()=>{const r=run([row(1,"A","B",3,1)]);expect(r.home).toMatchObject({scored:3,conceded:1});expect(r.away.scored).toBe(1);});
test("venue and attack defense estimate",()=>{const r=run(seven.map((_,i)=>row(i+1,"A","B",3,1)));expect(r.estimatedGoals).toBe(4);expect(r.homeVenue.total).toBe(7);});
test("recent scoring uses dated prior fixtures",()=>expect(run(seven).recentEstimate).toBe(2));
test("insufficient sample cannot qualify",()=>expect(run(seven.slice(0,6)).selected).toBeNull());
test("no invented value",()=>expect(run(seven).candidates.every(c=>c.value===null)).toBe(true));
test("one team at threshold does not trigger rejection",()=>expect(run(seven.map((_,i)=>row(i+1,"A","B",2,0))).candidates[0].mandatoryRejected).toBe(false));

test("one-sided scoring permits over 1.5 assessment",()=>{const r=run(seven.map((_,i)=>row(i+1,"A","C",3,0)));expect(r.candidates[0]).toMatchObject({eligible:true,oneSidedScoring:true,mandatoryRejected:false});expect(r.selected.bet).toBe("OVER 1.5");});
test("no team evidence rejects every line",()=>expect(run([]).candidates.every(c=>!c.eligible)).toBe(true));

test("FB-13 scoring support differs by goals line and direction",()=>{
 const r=run(seven.map((_,i)=>row(i+1,"A","B",3,1)));
 expect(r.candidates[0].components.scoring).toBeGreaterThan(r.candidates[2].components.scoring);
 expect(r.candidates[0].components.scoring+r.candidates[1].components.scoring).toBeCloseTo(100);
});
test("FB-13 missing contextual scoring is not zero",()=>{
 const c=run(seven.map((_,i)=>row(i+1,"A","C",3,0))).candidates[0];
 expect(c.components.scoring).toBeNull();
 expect(c.components.recentScoring).toBeNull();
 expect(c.components.leagueScore).toBeNull();
 expect(c.confidence).toBeCloseTo(c.components.historical);
});
test("FB-13 league context excludes selected team fixtures",()=>{
 const other=Array.from({length:20},(_,i)=>row(i+1,"C","D",0,0));
 const c=run([...seven,...other]).candidates[0];
 expect(c.leagueSample).toBe(20);
 expect(c.components.leagueScore).toBe(0);
 expect(c.mandatoryRejected).toBe(true);
});

test("recent and league components exclude normalized same-day and future results", () => {
  const fixture = {...bet, DATE: "30-Nov", BET_ID: "2026/11/29 - 001"};
  const late = [
    {...row(30, "A", "B", 8, 8), DATE: "30-Nov", BET_ID: "2026/11/29 - 001"},
    {...row(30, "C", "D", 8, 8), DATE: "2026-12-01"},
  ];
  const other = Array.from({length: 20}, (_, i) => row(i + 1, "C", "D", 0, 0));
  const report = evaluateOverUnder(buildHistoricalMatchHistory([...seven, ...other, ...late]).matches, fixture, (w, n) => w / n);
  const over = report.candidates[0];
  expect(report.recentEstimate).toBe(2);
  expect(over.leagueSample).toBe(20);
  expect(over.components.leagueScore).toBe(0);
});
