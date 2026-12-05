import { contextualScore } from "./recentFormService";
import { analyzeRecentForm } from "./recentFormService";
test("newest wins indicate improving momentum and trend",()=>expect(analyzeRecentForm(["W","W","D","L","L"])).toMatchObject({momentum:"improving",trend:"improving",streak:2}));
test("newest losses indicate declining momentum and trend",()=>expect(analyzeRecentForm(["L","L","D","W","W"])).toMatchObject({momentum:"declining",trend:"declining",streak:2}));
test("missing slots break streak",()=>expect(analyzeRecentForm(["W","","W","L","L"]).streak).toBe(1));
test("missing results are not losses",()=>expect(analyzeRecentForm(["D","","","", "D"]).multiplier).toBeCloseTo(1.1));
test("no evidence is neutral",()=>expect(analyzeRecentForm(["","?"]).multiplier).toBe(1));
test("aggregate fallback remains supported",()=>expect(analyzeRecentForm([], {wins:3,draws:1,losses:1}).multiplier).toBeCloseTo(1.2));
test("adjustments are capped",()=>{expect(analyzeRecentForm(["W","W","W","W","W"]).multiplier).toBe(1.2);expect(analyzeRecentForm(["L","L","L","L","L"]).multiplier).toBe(0.8);});

test("FB-12 preserves full historical weight at seven fixtures",()=>{
 const result=contextualScore(40,{}, {homeWins:5},"home","DC",{},7);
 expect(result.weights[0]).toBeCloseTo(0.55);
 expect(result.historyState).toBe("available");
});
test("FB-12 limited history transfers weight to available form",()=>{
 const result=contextualScore(40,{}, {homeWins:5},"home","DC",{},3);
 expect(result.weights[0]).toBeCloseTo(0.55*3/7);
 expect(result.historyState).toBe("limited");
 expect(result.weights.reduce((a,b)=>a+b,0)).toBeCloseTo(1);
});
test("FB-12 missing history is distinct from observed zero success",()=>{
 expect(contextualScore(null,{}, {homeWins:5},"home","DC",{},0).historyState).toBe("missing");
 expect(contextualScore(0,{}, {homeWins:5},"home","DC",{},15).historyState).toBe("available");
});
