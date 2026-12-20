import {applyHybrid10} from "./hybrid10Service";

function card(marketKey, wilsonWinRate, side) {
  return {marketKey, stakeEligible:true, recommendation:{bet:marketKey, side, wilsonWinRate, modelScore:80}};
}

test.each([
  ["SW","home","1X"], ["SW","home","Over 1.5"], ["SW","away","12"],
  ["Under 4.5",null,"1X"], ["Under 4.5",null,"X2"], ["Over 1.5",null,"1X"],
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
