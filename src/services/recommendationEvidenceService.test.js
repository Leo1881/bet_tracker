import {sampleLabel} from "./recommendationEvidenceService";
import {marketOf,marketPerformance,recommendationEvidence,validatedAdjustment} from "./recommendationEvidenceService";
test("DC12 separated",()=>expect(marketOf({BET_TYPE:"Double Chance",BET_SELECTION:"12"})).toBe("Double Chance 12"));
test("market reporting separate",()=>expect(marketPerformance([{COUNTRY:"X",LEAGUE:"Y",BET_TYPE:"Win",RESULT:"Win"},{COUNTRY:"X",LEAGUE:"Y",BET_TYPE:"Double Chance 12",RESULT:"Loss"}],"X","Y","Straight Win").winRate).toBe(1));
test("model score is not probability",()=>expect(recommendationEvidence({bet:"A",confidence:80,winRate:90})).toMatchObject({historicalSuccessRate:90,estimatedProbability:null,rankingScore:80}));
test("mandatory rejection stays zero",()=>expect(recommendationEvidence({bet:"OVER 1.5",confidence:99,mandatoryRejected:true}).rankingScore).toBe(0));
test("no clear trend stays zero",()=>expect(recommendationEvidence({bet:"No clear trend",confidence:90}).eligible).toBe(false));
test("no validated data means neutral",()=>expect(validatedAdjustment([],{market:"Win",score:80})).toEqual({multiplier:1,estimatedProbability:null,reject:false}));
test("unvalidated records ignored",()=>expect(validatedAdjustment(Array(200).fill({market:"Win",modelScore:80,outcome:1,expectedProbability:0.5}),{market:"Win",score:80})).toMatchObject({multiplier:1}));

test.each([[0, "none"], [1, "insufficient"], [2, "insufficient"], [3, "very limited"],
  [6, "very limited"], [7, "limited"], [19, "limited"], [20, "standard"]])(
  "classifies a sample of %s fixtures as %s",
  (count, label) => expect(sampleLabel(count)).toBe(label)
);
