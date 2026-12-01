import { buildHistoricalMatchHistory } from "./historicalMatchService";
import { getUnbeatenHistory,evaluateDoubleChance } from "./doubleChanceService";
const bet={HOME_TEAM:"A",AWAY_TEAM:"B",COUNTRY:"X",LEAGUE:"Y"};
const row=(d,h,a,hs,as)=>({DATE:d,HOME_TEAM:h,AWAY_TEAM:a,HOME_SCORE:hs,AWAY_SCORE:as,COUNTRY:"X",LEAGUE:"Y",BET_TYPE:"Over/Under",RESULT:"Loss"});
const history=rows=>buildHistoricalMatchHistory(rows).matches;
const wilson=(w,n)=>{const p=w/n,z=1.96;return (p+z*z/(2*n)-z*Math.sqrt((p*(1-p)+z*z/(4*n))/n))/(1+z*z/n);};
test("unique fixtures and zero scores count actual unbeaten outcomes",()=>{const m=history([row(1,"A","B",0,0),row(1,"A","B",0,0),row(2,"A","B",1,0),row(3,"A","B",0,1)]);expect(getUnbeatenHistory(m,"A","X","Y","home")).toMatchObject({unbeaten:2,total:3});});
test("fallback counts actual away outcomes",()=>expect(getUnbeatenHistory(history([row(1,"C","A",0,1),row(2,"C","A",0,0)]),"A","X","Y","home")).toMatchObject({unbeaten:2,total:2,venueSpecific:false}));
test("sparse venue history falls back to all competition venues",()=>expect(getUnbeatenHistory(history([row(1,"A","C",0,1),row(2,"C","A",0,1)]),"A","X","Y","home")).toMatchObject({unbeaten:1,total:2,venueSpecific:false}));
test("independent selection and direct Wilson",()=>{const m=history([1,2,3,4].map(d=>row(d,"A","B",0,1)));const r=evaluateDoubleChance(m,bet,{},wilson);expect(r.selected.side).toBe("away");expect(r.selected.base).toBeCloseTo(100*wilson(4,4));});
test("equal evidence does not force home",()=>expect(evaluateDoubleChance(history([1,2,3].map(d=>row(d,"A","B",0,0))),bet,{},wilson).selected).toBeNull());
test("insufficient history does not force selection",()=>expect(evaluateDoubleChance(history([row(1,"A","B",1,0)]),bet,{},wilson).selected).toBeNull());
test("missing odds do not invent market support",()=>expect(evaluateDoubleChance([],bet,{},wilson).candidates[0].marketSupport).toBeNull());
test("sufficient venue history remains preferred",()=>expect(getUnbeatenHistory(history([row(1,"A","C",0,1),row(2,"A","C",0,1),row(3,"A","C",0,1),row(4,"C","A",0,1)]),"A","X","Y","home")).toMatchObject({unbeaten:0,total:3,venueSpecific:true}));

test("sufficient venue evidence remains preferred",()=>expect(getUnbeatenHistory(history([row(1,"A","C",0,1),row(2,"A","C",0,1),row(3,"A","C",0,1),row(4,"C","A",0,1)]),"A","X","Y","home")).toMatchObject({unbeaten:0,total:3,venueSpecific:true}));
