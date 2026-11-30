import { analyzeRecentForm } from "./recentFormService";
test("newest wins indicate improving momentum and trend",()=>expect(analyzeRecentForm(["W","W","D","L","L"])).toMatchObject({momentum:"improving",trend:"improving",streak:2}));
test("newest losses indicate declining momentum and trend",()=>expect(analyzeRecentForm(["L","L","D","W","W"])).toMatchObject({momentum:"declining",trend:"declining",streak:2}));
test("missing slots break streak",()=>expect(analyzeRecentForm(["W","","W","L","L"]).streak).toBe(1));
test("missing results are not losses",()=>expect(analyzeRecentForm(["D","","","", "D"]).multiplier).toBeCloseTo(1.1));
test("no evidence is neutral",()=>expect(analyzeRecentForm(["","?"]).multiplier).toBe(1));
test("aggregate fallback remains supported",()=>expect(analyzeRecentForm([], {wins:3,draws:1,losses:1}).multiplier).toBeCloseTo(1.2));
test("adjustments are capped",()=>{expect(analyzeRecentForm(["W","W","W","W","W"]).multiplier).toBe(1.2);expect(analyzeRecentForm(["L","L","L","L","L"]).multiplier).toBe(0.8);});
