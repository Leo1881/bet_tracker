import {evaluateDoubleChance12} from "./doubleChance12Service";
import {buildHistoricalMatchHistory} from "./historicalMatchService";
const bet={HOME_TEAM:"A",AWAY_TEAM:"B",COUNTRY:"X",LEAGUE:"Y"};
const row=(d,h="A",a="B",hs=1,as=0)=>({DATE: "2026-01-" + String(d).padStart(2, "0"),HOME_TEAM:h,AWAY_TEAM:a,RESULT: "Win", HOME_SCORE:hs,AWAY_SCORE:as,COUNTRY:"X",LEAGUE:"Y"});
const run=(rows,b=bet,f={})=>evaluateDoubleChance12(buildHistoricalMatchHistory(rows).matches,b,f,(w,n)=>w/n*0.8);
const seven=Array.from({length:7},(_,i)=>row(i+1));
test("unique non-draws and direct Wilson input",()=>{const r=run([...seven,seven[0]]);expect(r.sample.total).toBe(7);expect(r.base).toBe(80);expect(r.eligible).toBe(true);});
test("zero zero draw counts",()=>expect(run([...seven,row(8,"A","B",0,0)]).sample.draws).toBe(1));
test("threshold rejects exactly twenty percent",()=>expect(run([...seven,row(8),row(9,"A","B",0,0),row(10,"A","B",1,1)]).eligible).toBe(false));
test("insufficient data rejected",()=>expect(run(seven.slice(0,6)).eligible).toBe(false));
test("league fallback uses selected sample",()=>expect(run(seven.map((r,i)=>row(i+1,"C","D"))).source).toBe("selected league fixtures"));
test("individual rates retained",()=>{const r=run([...seven,row(8,"A","C",0,0)]);expect(r.homeStats.draws).toBe(1);expect(r.awayStats.draws).toBe(0);});
test("recent draws reduce score",()=>expect(run(seven,bet,{homeSequence:["D","D","D"]}).confidence).toBeLessThan(run(seven).confidence));
test("odds normalized and missing odds neutral",()=>{expect(run(seven).impliedDraw).toBeNull();expect(run(seven,{...bet,ODDS1:2,ODDSX:4,ODDS2:2}).impliedDraw).toBeCloseTo(0.2);});

test("shared fixtures are counted once in the combined sample",()=>{
 const r=run(seven);
 expect(r.composition).toMatchObject({home:7,away:7,shared:7,unique:7,homeOnly:0,awayOnly:0,oneSided:false,leagueFallback:false});
});
test("one-sided evidence is identified without changing eligibility",()=>{
 const r=run(seven.map((_,i)=>row(i+1,"A","C")));
 expect(r.composition).toMatchObject({home:7,away:0,shared:0,unique:7,oneSided:true,leagueFallback:false});
 expect(r.eligible).toBe(true);
});
test("league fallback is distinguished from team sample",()=>{
 const r=run(seven.map((_,i)=>row(i+1,"C","D")));
 expect(r.composition).toMatchObject({home:0,away:0,unique:0,leagueFallback:true});
 expect(r.sample.total).toBe(7);
});
test("draw penalty diagnostics preserve the original score and cap",()=>{
 const r=run(seven,bet,{homeSequence:["D","D","D"]});
 expect(r.adjustment.dominant).toContain("Recent form draw rate");
 expect(r.adjustment.penalty).toBeCloseTo(0.15);
 expect(r.adjustment.beforePenalty).toBeCloseTo(85);
 expect(r.adjustment.afterPenalty).toBeCloseTo(85*0.85);
 expect(r.confidence).toBeCloseTo(r.adjustment.afterPenalty);
});

test("the unique fixture draw rate weights each fixture once in asymmetric samples", () => {
  const home = Array.from({length: 9}, (_, i) => row(i + 1, "A", "C", 1, 0));
  const report = run([...home, row(10, "D", "B", 0, 0)]);
  expect(report.sample).toMatchObject({total: 10, draws: 1, rate: 0.1});
  expect(report.homeStats.rate).toBe(0);
  expect(report.awayStats.rate).toBe(1);
  expect(report.adjustment.signals.some(signal => signal.name === "Away historical draw rate")).toBe(false);
  expect(report.eligible).toBe(true);
});

test("draw diagnostics expose available, zero and excluded signals without changing the penalty", () => {
  const home = Array.from({length: 9}, (_, i) => row(i + 1, "A", "C", 1, 0));
  const report = run([...home, row(10, "D", "B", 0, 0)], bet, {homeSequence: ["D", "D", "D"]});
  const indicators = report.adjustment.indicators;
  expect(indicators).toHaveLength(6);
  expect(indicators[0]).toMatchObject({rate: 0.1, sample: 10, qualifies: false});
  expect(indicators[1]).toMatchObject({rate: 0, sample: 9, qualifies: true});
  expect(indicators[2]).toMatchObject({rate: 1, sample: 1, qualifies: false, exclusion: expect.any(String)});
  expect(indicators[4]).toMatchObject({rate: 1, qualifies: true, dominant: true});
  expect(indicators[5]).toMatchObject({rate: null, qualifies: false});
  expect(report.adjustment.penalty).toBe(0.15);
  expect(report.adjustment.afterPenalty).toBeCloseTo(report.adjustment.afterDrawPenalty * report.adjustment.fallbackMultiplier);
  expect(run(seven.map(fixture => ({...fixture, LEAGUE: "Other"}))).adjustment.fallbackMultiplier).toBe(0.95);
  expect(run(home).adjustment.indicators[2]).toMatchObject({rate: null, sample: 0, qualifies: false});
});
