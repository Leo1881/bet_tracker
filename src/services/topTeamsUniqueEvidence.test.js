import { getTopTeamsByBestMarket, getTopTeams } from "./analyticsService";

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


test("goals market evidence is attributed to both participants without inflating fixture evidence", () => {
  const goal = { ...bet(), BET_TYPE: "Over 1.5", BET_SELECTION: "Over 1.5", TEAM_INCLUDED: "Over 1.5" };
  const rows = rank([goal, goal]);
  expect(rows.map(row => row.teamName).sort()).toEqual(["Alpha", "Beta"]);
  for (const row of rows) {
    expect(row.totalBets).toBe(2);
    expect(row.uniqueFixtures).toBe(1);
    expect(row.uniqueSelections).toBe(1);
    expect(row.uniqueSelectionWins).toBe(1);
  }
});

test("under losses are attributed to both participants", () => {
  const rows = rank([{ ...bet(1, "Loss"), BET_TYPE: "Under 3.5", BET_SELECTION: "Under 3.5" }]);
  expect(rows).toHaveLength(2);
  for (const row of rows) expect(row.uniqueSelectionLosses).toBe(1);
});

test("straight win and double chance retain selected-team attribution", () => {
  for (const type of ["Win", "Double Chance"]) {
    const rows = rank([{ ...bet(), BET_TYPE: type, BET_SELECTION: type === "Win" ? "Home Win" : "1X" }]);
    expect(rows.map(row => row.teamName)).toEqual(["Alpha"]);
  }
});


test("actual team form is independent of goals betting success", () => {
  const goal = { ...bet(), BET_TYPE: "Over 1.5", BET_SELECTION: "Over 1.5", HOME_SCORE: 1, AWAY_SCORE: 2 };
  const rows = rank([goal, goal]);
  expect(rows.find(r => r.teamName === "Alpha").teamForm).toEqual({ played: 1, wins: 0, draws: 0, losses: 1 });
  expect(rows.find(r => r.teamName === "Beta").teamForm).toEqual({ played: 1, wins: 1, draws: 0, losses: 0 });
  expect(rows.every(r => r.recentWinRate === 100)).toBe(true);
});

test("actual form includes draws and excludes conflicting or missing scores", () => {
  const draw = { ...bet(), HOME_SCORE: 0, AWAY_SCORE: 0 };
  const conflict = { ...bet(2), HOME_SCORE: 2, AWAY_SCORE: 0 };
  const row = rank([draw, conflict, { ...conflict, HOME_SCORE: 3 }, bet(3)])[0];
  expect(row.teamForm).toEqual({ played: 1, wins: 0, draws: 1, losses: 0 });
});

test("recent betting performance counts distinct selections instead of any winning bet per fixture", () => {
  const row = rank([bet(), bet(), bet(1, "Loss", "Away Win")])[0];
  expect(row.recentBets).toBe(2);
  expect(row.recentWinRate).toBe(50);
});


test("legacy ranking cannot qualify on duplicate selections alone", () => {
  expect(getTopTeams(Array.from({length: 20}, () => bet()))).toEqual([]);
});

test("legacy goals attribution includes both teams with unique evidence", () => {
  const rows = Array.from({length: 10}, (_, i) => ({
    ...bet(i + 1), BET_TYPE: "Over 1.5", BET_SELECTION: "Over 1.5"
  }));
  const ranked = getTopTeams([...rows, ...rows]);
  expect(ranked.map(r => r.teamName).sort()).toEqual(["Alpha", "Beta"]);
  for (const row of ranked) {
    expect(row.uniqueSelections).toBe(10);
    expect(row.recentBets).toBe(10);
  }
});

test("unknown and blank market types do not qualify as straight wins", () => {
  for (const type of ["", "Unknown", "Winning margin"]) {
    expect(rank([{...bet(), BET_TYPE: type}])).toEqual([]);
  }
});


test("legacy and active rankings share actual form independent of market attribution", () => {
  const rows = Array.from({length: 10}, (_, i) => ({
    ...bet(i + 1), HOME_SCORE: i % 2, AWAY_SCORE: 1
  }));
  rows.push({...bet(11), TEAM_INCLUDED: "Beta", HOME_SCORE: 2, AWAY_SCORE: 0});
  const legacy = getTopTeams(rows).find(r => r.teamName === "Alpha");
  const active = rank(rows, 10).find(r => r.teamName === "Alpha");
  expect(legacy.teamForm).toEqual(active.teamForm);
  expect(active.teamForm).toEqual({played: 10, wins: 1, draws: 5, losses: 4});
});
