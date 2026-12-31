import {applyHybrid10} from "./hybrid10Service";

function card(marketKey, wilsonWinRate, side) {
  return {marketKey, stakeEligible:true, recommendation:{bet:marketKey, side, wilsonWinRate, modelScore:80}};
}

test.each([
  ["SW","home","1X"], ["SW","home","Over 1.5"], ["SW","away","12"],
  ["Over 1.5",null,"1X"],
])("promotes %s %s to %s once and preserves every candidate", (market,side,target) => {
  const best = card(market,65,side);
  const alternative = card(target,72);
  const baseline = {best, ranked:[best,alternative]};
  const result = applyHybrid10(baseline);
  expect(result.best.marketKey).toBe(target);
  expect(result.best.rankingChange.originalMarket).toBe(market);
  expect(result.ranked).toEqual([result.best,best]);
  expect(baseline.ranked).toEqual([best,alternative]);
  expect(alternative.rankingChange).toBeUndefined();
  expect(applyHybrid10(result)).toBe(result);
});

test("does not relax eligibility, change AVOID or switch on weak evidence", () => {
  const best = card("Over 1.5",70);
  const baseline = {best, ranked:[best,card("X2",95),card("1X",70),card("1X",null),
    {...card("1X",90),stakeEligible:false}]};
  expect(applyHybrid10(baseline)).toBe(baseline);
  const avoid = {best:{stakeEligible:false},ranked:baseline.ranked};
  expect(applyHybrid10(avoid)).toBe(avoid);
});

const prices = {ODDS1:"1.30", ODDS2:7, ODDSX:4};
const rejected = {
  marketKey:"1X", minimumScore:70, stakeEligible:false, riskLevel:"High",
  recommendation:{bet:"Home or Draw", eligible:false, totalBets:1, modelScore:70},
  rejectionDetails:[{id:"market",reason:"Fewer than three historical fixtures"}]
};
const avoid = candidate => ({best:{recommendation:{bet:"AVOID"}}, ranked:[candidate]});

test.each([0,1,2])("Rule A recovers a favourite with %i prior games",totalBets=>{
  const original=avoid({...rejected,recommendation:{...rejected.recommendation,totalBets}});
  const result=applyHybrid10(original,prices);
  expect(result.best).toMatchObject({stakeEligible:true,marketKey:"1X",riskLevel:"High",
    rankingChange:{rule:"avoid-rule-a"},rejectionDetails:[]});
  expect(result.ranked).toEqual([result.best]);
  expect(original.ranked[0].stakeEligible).toBe(false);
});

test("Rule A protects away favourites and leaves existing recommendations alone",()=>{
  const x2={...rejected,marketKey:"X2",recommendation:{...rejected.recommendation,bet:"Away or Draw"}};
  const fixture={...prices,ODDS2:1.2};
  const result=applyHybrid10(avoid(x2),fixture);
  expect(result.best.marketKey).toBe("X2");
  const original={best:card("12",80),ranked:[x2]};
  expect(applyHybrid10(original,fixture)).toBe(original);
});

test("Rule A requires a clear favourite and valid prices",()=>{
  const original=avoid(rejected);
  for(const override of [{ODDS1:1.31},{ODDS1:1},{ODDSX:null},{ODDSX:1.3},{ODDS2:1.3},{ODDS2:1.2}])
    expect(applyHybrid10(original,{...prices,...override})).toBe(original);
});

test("no other markets, extra rejections or Restricted B",()=>{
  for(const override of [
    {marketKey:"12"},{marketKey:"Under 4.5"},{marketKey:"SW"},
    {recommendation:{...rejected.recommendation,totalBets:3}},
    {recommendation:{...rejected.recommendation,modelScore:69.99}},
    {rejectionDetails:[...rejected.rejectionDetails,{id:"market-ranking"}]},
    {rejectionDetails:[{id:"upstream-avoid"}]},
    {recommendation:{...rejected.recommendation,modelScore:69.7,eligible:true},rejectionDetails:[{id:"model-score"}]}
  ]) {
    const original=avoid({...rejected,...override});
    expect(applyHybrid10(original,prices)).toBe(original);
  }
});
