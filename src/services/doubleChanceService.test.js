import { buildHistoricalMatchHistory } from "./historicalMatchService";
import { getUnbeatenHistory,evaluateDoubleChance } from "./doubleChanceService";
const bet={HOME_TEAM:"A",AWAY_TEAM:"B",COUNTRY:"X",LEAGUE:"Y"};
const row=(d,h,a,hs,as)=>({DATE: "2026-01-" + String(d).padStart(2, "0"),HOME_TEAM:h,AWAY_TEAM:a,HOME_SCORE:hs,AWAY_SCORE:as,COUNTRY:"X",LEAGUE:"Y",BET_TYPE:"Over/Under",RESULT:"Loss"});
const history=rows=>buildHistoricalMatchHistory(rows).matches;
const wilson=(w,n)=>{const p=w/n,z=1.96;return (p+z*z/(2*n)-z*Math.sqrt((p*(1-p)+z*z/(4*n))/n))/(1+z*z/n);};
test("unique fixtures and zero scores count actual unbeaten outcomes",()=>{const m=history([row(1,"A","B",0,0),row(1,"A","B",0,0),row(2,"A","B",1,0),row(3,"A","B",0,1)]);expect(getUnbeatenHistory(m,"A","X","Y","home")).toMatchObject({unbeaten:2,total:3});});
test("fallback counts actual away outcomes",()=>expect(getUnbeatenHistory(history([row(1,"C","A",0,1),row(2,"C","A",0,0)]),"A","X","Y","home")).toMatchObject({unbeaten:2,total:2,venueSpecific:false}));
test("sparse venue history falls back to all competition venues",()=>expect(getUnbeatenHistory(history([row(1,"A","C",0,1),row(2,"C","A",0,1)]),"A","X","Y","home")).toMatchObject({unbeaten:1,total:2,venueSpecific:false}));
test("independent selection and direct Wilson",()=>{const m=history([1,2,3,4].map(d=>row(d,"A","B",0,1)));const r=evaluateDoubleChance(m,bet,{},wilson);expect(r.selected.side).toBe("away");expect(r.selected.base).toBeCloseTo(100*wilson(4,4));});
test("equal evidence does not force home",()=>expect(evaluateDoubleChance(history([1,2,3].map(d=>row(d,"A","B",0,0))),bet,{},wilson).selected).toBeNull());
test("insufficient history does not force selection",()=>expect(evaluateDoubleChance(history([row(1,"A","B",1,0)]),bet,{},wilson).selected).toBeNull());
test("missing odds do not invent market support",()=>expect(evaluateDoubleChance([],bet,{},wilson).candidates[0].marketSupport).toBeNull());


test("seven venue fixtures retain priority",()=>expect(getUnbeatenHistory(history([...Array.from({length:7},(_,i)=>row(i+1,"A","C",0,1)),row(8,"C","A",0,1)]),"A","X","Y","home")).toMatchObject({unbeaten:0,total:7,venueSpecific:true}));

test("a lone eligible candidate bypasses the separation requirement", () => {
  const rows = history([1, 2, 3].map(day => row(day, "A", "C", 1, 0)));
  const {selected, candidates, selectionDiagnostics} = evaluateDoubleChance(rows, bet, {}, wilson);
  expect(selected.side).toBe("home");
  expect(selectionDiagnostics).toMatchObject({eligibleCount: 1, separationBypassed: true, rankGap: null});
  expect(candidates[1]).toMatchObject({eligible: false, rate: null, base: null});
});
