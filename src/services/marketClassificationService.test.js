import { classifyMarketFamily, extractTotalsSideAndLine } from "./marketClassificationService";
import { classifyBetForTeamRecord } from "./teamBetWinStatsService";

test("shared classifier recognizes supported market families", () => {
  for (const type of ["Win", "Straight Win", "1X2"]) expect(classifyMarketFamily(type)).toBe("Straight Win");
  for (const type of ["Double Chance", "Double Chance 12", "Double Chance X2"]) expect(classifyMarketFamily(type)).toBe("Double Chance");
  for (const type of ["Over 1.5", "Under 3,5", "Over/Under"]) expect(classifyMarketFamily(type)).toBe("Over/Under");
});

test("unknown types are not classified by incidental words", () => {
  for (const type of ["", "Unknown", "Winning margin", "Turnover"]) expect(classifyMarketFamily(type)).toBe("Other");
});

test("individual totals lines and double chance 12 remain available in team records", () => {
  expect(extractTotalsSideAndLine({BET_TYPE:"Over", BET_SELECTION:"O 1,5"})).toEqual({side:"over",line:1.5});
  expect(classifyBetForTeamRecord({BET_TYPE:"Over 3.5"})).toBe("Over 3.5");
  expect(classifyBetForTeamRecord({BET_TYPE:"Double Chance",BET_SELECTION:"12"})).toBe("Double Chance 12");
});
