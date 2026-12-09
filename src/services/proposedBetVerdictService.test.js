import {teamsMatch} from "../utils/teamNameUtils";
import { getProposedBetVerdict } from "./proposedBetVerdictService";

const verdict = (type, selection, recommendedType, recommendedBet, team = "Alpha") =>
  getProposedBetVerdict(
    { BET_TYPE: type, BET_SELECTION: selection, TEAM_INCLUDED: team },
    { type: recommendedType, recommendation: { bet: recommendedBet } },
    "Alpha", "Beta", (a,b) => !!a && !!b && a.toLowerCase() === b.toLowerCase()
  ).agrees;

test("straight win matches the selected team and market", () => {
  expect(verdict("Win", "Home Win", "Straight Win", "Alpha")).toBe(true);
  expect(verdict("Double Chance", "1X", "Straight Win", "Alpha")).toBe(false);
});
test("unknown market cannot match a straight win", () => {
  expect(verdict("Unknown", "Home Win", "Straight Win", "Alpha")).toBe(false);
});
test("double chance 12 is distinct from team or draw", () => {
  expect(verdict("Double Chance", "1X", "Double Chance", "Alpha or Draw")).toBe(true);
  expect(verdict("Double Chance", "12", "Double Chance", "Alpha or Draw")).toBe(false);
  expect(verdict("Double Chance", "12", "Double Chance 12", "12")).toBe(true);
  expect(verdict("Double Chance", "1X", "Double Chance 12", "12")).toBe(false);
});
test("totals require exact direction and line", () => {
  expect(verdict("Over 1.5", "", "Over/Under", "OVER 1.5")).toBe(true);
  expect(verdict("Over", "Over 1,5", "Over/Under", "OVER 1.5")).toBe(true);
  expect(verdict("Over", "Over 2.5", "Over/Under", "OVER 1.5")).toBe(false);
  expect(verdict("Under", "Under 1.5", "Over/Under", "OVER 1.5")).toBe(false);
});
test("missing totals line cannot agree", () => {
  expect(verdict("Over", "Over", "Over/Under", "OVER 1.5")).toBe(false);
});
test("avoid never agrees with a proposed bet", () => {
  expect(verdict("Win", "Home Win", "Straight Win", "AVOID")).toBe(false);
});

const category = (type, selection, recommendedType, recommendedBet, team = "") =>
  getProposedBetVerdict(
    { BET_TYPE: type, BET_SELECTION: selection, TEAM_INCLUDED: team },
    { type: recommendedType, recommendation: { bet: recommendedBet } },
    "Alpha", "Beta", (a,b) => !!a && !!b && a.toLowerCase() === b.toLowerCase()
  );

test.each([
  ["Win","Home Win","Straight Win","Alpha","Agree",true],
  ["Win","Home Win","Double Chance","Alpha or Draw","Compatible selection",false],
  ["Win","Away Win","Double Chance 12","12","Compatible selection",false],
  ["Over","Over 2.5","Over/Under","OVER 1.5","Compatible selection",false],
  ["Win","Home Win","Over/Under","OVER 1.5","Different market",false],
  ["Win","Home Win","Straight Win","Beta","Disagree",false],
  ["Win","Home Win","None","AVOID","Avoid recommended",false],
])("classifies %s %s against %s %s", (type, selection, market, pick, expected, agrees) => {
  expect(category(type,selection,market,pick)).toMatchObject({category:expected,agrees});
});

test("conflicting team and selection do not count as exact agreement", () => {
  expect(category("Win","Home Win","Straight Win","Alpha","Beta")).toMatchObject({category:"Disagree",agrees:false});
});

test("uses real team aliases and identifies away double chance", () => {
  const result = getProposedBetVerdict(
    {BET_TYPE: "Double Chance", BET_SELECTION: "X2", TEAM_INCLUDED: "Man Utd"},
    {type: "Double Chance", recommendation: {bet: "Manchester United or Draw"}},
    "Arsenal", "Manchester United", teamsMatch,
  );
  expect(result).toMatchObject({category: "Agree", agrees: true});
});
