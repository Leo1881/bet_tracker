import { getTopTeamsByBestMarket } from "./analyticsService";

const bet = (day = 1, result = "Win", selection = "Home Win") => ({
  BET_ID: "2026/12/01 - 001",
  DATE: "2026-11-" + String(day).padStart(2, "0"),
  COUNTRY: "England",
  LEAGUE: "League",
  HOME_TEAM: "Alpha",
  AWAY_TEAM: "Beta",
  TEAM_INCLUDED: "Alpha",
  BET_TYPE: "Win",
  BET_SELECTION: selection,
  RESULT: result,
});
const rank = (rows, minSettled = 1) =>
  getTopTeamsByBestMarket(rows, { minSettled, activeWithinDays: 0 });

test("repeated wins and losses do not inflate selection evidence or Wilson score", () => {
  const rows = [bet(1), bet(2, "Loss")];
  const original = rank(rows)[0];
  const repeated = rank([...rows, ...rows, ...rows])[0];
  expect(repeated.totalBets).toBe(6);
  expect(repeated.uniqueFixtures).toBe(2);
  expect(repeated.uniqueSelections).toBe(2);
  expect(repeated.uniqueSelectionWins).toBe(1);
  expect(repeated.uniqueSelectionLosses).toBe(1);
  expect(repeated.wilsonWinRate).toBe(original.wilsonWinRate);
  expect(repeated.compositeScore).toBe(original.compositeScore);
});

test("duplicates cannot satisfy minimum sample size", () => {
  expect(rank(Array.from({ length: 20 }, () => bet()), 10)).toEqual([]);
});

test("conflicting selection outcomes are excluded from Wilson evidence", () => {
  const row = rank([bet(1), bet(1, "Loss"), bet(2)])[0];
  expect(row.conflictingSelections).toBe(1);
  expect(row.uniqueSelections).toBe(1);
  expect(row.uniqueSelectionWins).toBe(1);
  expect(row.wilsonWinRate).toBe(rank([bet(2)])[0].wilsonWinRate);
});

test("distinct selections on one fixture remain separate", () => {
  const row = rank([bet(1), bet(1, "Loss", "Away Win")])[0];
  expect(row.uniqueFixtures).toBe(1);
  expect(row.uniqueSelections).toBe(2);
});

test("different market selections remain distinct in their respective market rows", () => {
  const rows = [bet(), { ...bet(), BET_TYPE: "Double Chance", BET_SELECTION: "1X" }];
  for (const forceMarket of ["Straight Win", "Double Chance"]) {
    const row = getTopTeamsByBestMarket(rows, { minSettled: 1, activeWithinDays: 0, forceMarket })[0];
    expect(row.bestMarket).toBe(forceMarket);
    expect(row.uniqueSelections).toBe(1);
  }
});
