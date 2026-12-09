import {
  activeDashboardFilterCount, dashboardFilterOptions, emptyDashboardFilters,
  filterDashboardHistory, prepareDashboardHistory, summarizeDashboard, validateWinRateRange,
} from "./dashboardService";

const bet = (overrides = {}) => ({
  DATE: "2026-10-10", BET_ID: "2026/10/08 - 1",
  COUNTRY: "South Africa", LEAGUE: "Premier League",
  HOME_TEAM: "City FC", AWAY_TEAM: "Athletic", TEAM_INCLUDED: "City FC",
  BET_TYPE: "Win", BET_SELECTION: "Home Win", RESULT: "Win", ...overrides,
});
const isoDate = offset => new Date(Date.UTC(2026, 0, offset)).toISOString().slice(0, 10);
const summarize = (rows, minimumSample) => summarizeDashboard(prepareDashboardHistory(rows).selections, minimumSample);

test("deduplicates normalized selections across slips while preserving distinct markets and competitions", () => {
  const rows = [
    bet(),
    bet({BET_ID: "2026/10/09 - 2", DATE: "10-Oct", COUNTRY: " SOUTH  AFRICA ",
      LEAGUE: " premier league ", HOME_TEAM: " city  fc ", AWAY_TEAM: " ATHLETIC ",
      BET_TYPE: " Straight  Win ", BET_SELECTION: " 1 ", RESULT: " WIN "}),
    bet({BET_TYPE: "Win", BET_SELECTION: "Away Win", RESULT: "Loss"}),
    bet({BET_TYPE: "Double Chance", BET_SELECTION: "1X"}),
    bet({COUNTRY: "England"}),
    bet({LEAGUE: "National League"}),
  ];
  const history = prepareDashboardHistory(rows);
  expect(history.duplicatesRemoved).toBe(1);
  expect(summarizeDashboard(history.selections)).toMatchObject({total: 5, fixtures: 3, outcomes: {win: 4, loss: 1}});
  const teams = dashboardFilterOptions(history.selections, "south africa").team;
  const city = teams.filter(([, label]) => label.startsWith("City FC"));
  expect(city).toHaveLength(3);
  expect(filterDashboardHistory(history, {team: city.find(([, label]) => label.includes("England"))[0]})).toHaveLength(1);
  expect(rows[1].DATE).toBe("10-Oct");
});

test("resolves a pending duplicate with a recorded outcome and excludes contradictory definitive outcomes", () => {
  const original = Object.freeze(bet({RESULT: ""}));
  const rows = [original, bet({RESULT: "Win"}), bet({BET_SELECTION: "Away Win", RESULT: "Loss"}),
    bet({BET_SELECTION: "2", RESULT: "Win"}), bet({BET_TYPE: "Over 2.5", RESULT: "Void"}),
    bet({BET_TYPE: "Over 2.5", RESULT: "Push"})];
  const history = prepareDashboardHistory(rows);
  expect(history.duplicatesRemoved).toBe(3);
  expect(summarizeDashboard(history.selections, 1)).toMatchObject({
    total: 3, fixtures: 1, outcomes: {win: 1, loss: 0, pending: 0, conflict: 2},
    overall: {sample: 1, winRate: 100},
  });
  expect(filterDashboardHistory(history, {result: "conflict"})).toHaveLength(2);
  expect(original.RESULT).toBe("");
});

test("keeps the betting outcome for both fixture participants across team and goals markets", () => {
  const history = prepareDashboardHistory([
    bet({BET_TYPE: "Over/Under", BET_SELECTION: "Over 2.5", TEAM_INCLUDED: "Over 2.5"}),
    bet({BET_TYPE: "Double Chance", BET_SELECTION: "City FC or Draw", RESULT: "Loss"}),
    bet({RESULT: "Win"}),
    bet({DATE: "2026-10-11", HOME_TEAM: "Other", AWAY_TEAM: "Opponent", TEAM_INCLUDED: "Athletic"}),
  ]);
  const team = dashboardFilterOptions(history.selections).team.find(([, label]) => label.startsWith("Athletic"))[0];
  const filtered = filterDashboardHistory(history, {team});
  expect(summarizeDashboard(filtered)).toMatchObject({total: 3, fixtures: 1, outcomes: {win: 2, loss: 1}});
});

test("uses full competition-scoped team evidence and handles true zero rates and missing evidence separately", () => {
  const rows = Array.from({length: 65}, (_, index) => bet({
    HOME_TEAM: `Team ${index}`, AWAY_TEAM: `Opponent ${index}`, RESULT: index === 64 ? "Loss" : "Win",
  })).concat([
    bet({HOME_TEAM: "Team 64", AWAY_TEAM: "Opponent 64", COUNTRY: "England", RESULT: "Win"}),
    bet({HOME_TEAM: "Pending A", AWAY_TEAM: "Pending B", RESULT: "Pending"}),
  ]);
  const history = prepareDashboardHistory(rows);
  const options = dashboardFilterOptions(history.selections).team;
  const team = options.find(([, label]) => label === "Team 64 (Premier League, South Africa)")[0];
  expect(filterDashboardHistory(history, {maxWinRate: "0"})).toHaveLength(1);
  expect(filterDashboardHistory(history, {team, maxWinRate: "0", result: "win"})).toHaveLength(0);
  expect(filterDashboardHistory(history, {team, maxWinRate: "0"})).toHaveLength(1);
  expect(filterDashboardHistory(history, {team, minWinRate: "1"})).toHaveLength(0);
  expect(filterDashboardHistory(history, {minWinRate: "0", maxWinRate: "100"})).toHaveLength(66);
  expect(validateWinRateRange({minWinRate: "81", maxWinRate: "80"})).toHaveProperty("error");
  expect(validateWinRateRange({minWinRate: "-1"})).toHaveProperty("error");
  expect(validateWinRateRange({maxWinRate: "101"})).toHaveProperty("error");
  expect(validateWinRateRange({maxWinRate: "invalid"})).toHaveProperty("error");
});

test("applies exact normalized categories and uses filtered rows for every metric", () => {
  const rows = [
    bet(), bet({DATE: "2026-10-11", RESULT: "Loss"}), bet({DATE: "2026-10-12", RESULT: "Pending"}),
    bet({COUNTRY: "South Africa Youth"}), bet({BET_TYPE: "Double Chance", BET_SELECTION: "1X"}),
    bet({BET_SELECTION: "Away Win"}),
  ];
  const history = prepareDashboardHistory(rows);
  const filters = {country: "  SOUTH   AFRICA ", league: "Premier League", betType: "Straight Win", betSelection: "Home"};
  const filtered = filterDashboardHistory(history, filters);
  const stats = summarizeDashboard(filtered, 1);
  expect(stats).toMatchObject({
    total: 3, fixtures: 3, outcomes: {win: 1, loss: 1, pending: 1},
    overall: {sample: 2, winRate: 50}, longestStreak: 1,
    bestMarket: {label: "Straight Win — Home", sample: 2, winRate: 50},
    worstLeague: {label: "Premier League (South Africa)", sample: 2, winRate: 50},
  });
  expect(stats.recent.every(row => row.winRate === 50 && row.sample === 2)).toBe(true);
  expect(activeDashboardFilterCount(filters)).toBe(4);
  expect(activeDashboardFilterCount(emptyDashboardFilters)).toBe(0);
  expect(filterDashboardHistory(history, emptyDashboardFilters)).toBe(history.selections);
});

test("uses fixture dates for chronology, reports unresolved dates and handles same-day ambiguity deterministically", () => {
  const rows = [
    bet({DATE: "1-Jan", BET_ID: "2025/12/31 - 1"}),
    bet({DATE: "2026/1/2", BET_ID: "2025/12/25 - 1", RESULT: "Loss"}),
    bet({DATE: "2-Jan", BET_ID: "2026/01/01 - 1", BET_SELECTION: "Away Win"}),
    bet({DATE: "3-Jan", BET_ID: "unusable"}),
    bet({DATE: "2026-02-30", RESULT: "Loss"}),
  ];
  const stats = summarize(rows);
  expect(stats).toMatchObject({total: 5, fixtures: 2, unresolvedDates: 2, unverifiedFixtures: 2, ambiguousDays: 1,
    overall: {sample: 5}, recent: [{sample: 3, wins: 2}, {sample: 3}, {sample: 3}]});
  expect(summarize([...rows].reverse())).toEqual(stats);
});

test("computes 20, 50 and 100 selection windows and reports actual shorter samples", () => {
  const rows = Array.from({length: 110}, (_, index) => bet({
    DATE: isoDate(index + 1), RESULT: index < 60 ? "Loss" : "Win",
  })).reverse();
  rows.push(bet({DATE: "2026-11-01", RESULT: "Pending"}), bet({DATE: "2026-11-02", RESULT: "Push"}));
  expect(summarize(rows)).toMatchObject({
    recent: [
      {limit: 20, sample: 20, wins: 20, losses: 0, winRate: 100},
      {limit: 50, sample: 50, wins: 50, losses: 0, winRate: 100},
      {limit: 100, sample: 100, wins: 50, losses: 50, winRate: 50},
    ],
    longestStreak: 50,
  });
  expect(summarize(rows.slice(0, 3)).recent.map(row => row.sample)).toEqual([3, 3, 3]);
});

test("groups each specific market and enforces the 30-settled threshold for both rankings", () => {
  const markets = [
    ["Win", "Home Win"], ["Win", "Away Win"], ["Double Chance", "1X"],
    ["Double Chance", "X2"], ["Double Chance 12", ""], ["Over 2.5", "Over 2.5"],
    ["Over/Under", "O 3,5"], ["Under 2.5", "Under 2.5"],
  ];
  const rows = markets.map(([BET_TYPE, BET_SELECTION]) => bet({BET_TYPE, BET_SELECTION}));
  const history = prepareDashboardHistory(rows);
  expect(history.selections.map(row => row.marketLabel)).toEqual([
    "Straight Win — Home", "Straight Win — Away", "Double Chance — 1X", "Double Chance — X2",
    "Double Chance — 12", "Over 2.5", "Over 3.5", "Under 2.5",
  ]);
  expect(summarizeDashboard(history.selections, 1)).toMatchObject({total: 8, fixtures: 1,
    bestMarket: {label: "Double Chance — 12", sample: 1}});
  const settled = Array.from({length: 30}, (_, index) => bet({DATE: isoDate(index + 1)}));
  const other = [
    bet({DATE: "2026-02-01", RESULT: "Pending"}), bet({DATE: "2026-02-02", RESULT: "Push"}),
    bet({DATE: "2026-02-03", RESULT: "Void"}), bet({DATE: "2026-02-04", RESULT: "Unknown"}),
  ];
  expect(summarize([...settled.slice(1), ...other])).toMatchObject({bestMarket: null, worstLeague: null});
  expect(summarize([...settled, ...other])).toMatchObject({bestMarket: {sample: 30}, worstLeague: {sample: 30},
    outcomes: {win: 30, pending: 1, push: 1, void: 1, unknown: 1}});
  expect(summarize([...settled, ...other], 31).bestMarket).toBeNull();
});

test("represents empty filters and non-settled selections without an artificial win rate", () => {
  const history = prepareDashboardHistory([bet({RESULT: "Draw"})]);
  expect(summarizeDashboard(history.selections)).toMatchObject({
    outcomes: {unknown: 1}, overall: {winRate: null}, longestStreak: null,
  });
  const empty = filterDashboardHistory(history, {country: "Spain"});
  expect(summarizeDashboard(empty)).toMatchObject({
    total: 0, fixtures: 0, bestMarket: null, worstLeague: null,
    overall: {wins: 0, losses: 0, sample: 0, winRate: null},
  });
});
