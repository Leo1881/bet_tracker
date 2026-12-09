import { prepareDashboardHistory } from "./dashboardService";
import {
  filterPerformanceReport, performanceDateRange, performanceDefaults, performanceDefaultSort,
  performanceDetails, performancePage, preparePerformanceReport,
} from "./performanceReportService";

const row = (overrides = {}) => ({
  DATE: "2026-10-01", BET_ID: "2026/09/30 - 1", COUNTRY: "ZA", LEAGUE: "Premier",
  HOME_TEAM: "United", AWAY_TEAM: "City", BET_TYPE: "Win", BET_SELECTION: "Home Win", RESULT: "Win", ...overrides,
});
const date = day => new Date(Date.UTC(2026, 9, day)).toISOString().slice(0, 10);
const report = rows => preparePerformanceReport(prepareDashboardHistory(rows));
const filtered = (data, overrides = {}) => filterPerformanceReport(data, {...performanceDefaults, minimum: 0, ...overrides});
const option = (data, group, label) => data.marketGroups[group].options.find(([, text]) => text === label)[0];

test("deduplicates across slips, excludes conflicts and non-binary outcomes, and separates fixtures from selections", () => {
  const data = report([
    row(), row({DATE: "1-Oct", BET_ID: "2026/10/01 - 2", COUNTRY: " za ", LEAGUE: " premier ", BET_SELECTION: "1"}),
    row({BET_SELECTION: "Away Win", RESULT: "Loss"}),
    row({BET_TYPE: "Over 2.5", BET_SELECTION: "Over 2.5"}),
    row({BET_TYPE: "Over 2.5", BET_SELECTION: "Over 2.5", RESULT: "Loss"}),
    ...["Pending", "Void", "Push", "Unknown"].map((RESULT, index) => row({DATE: date(index + 2), RESULT})),
    row({DATE: "unresolved", BET_ID: "invalid", RESULT: "Win"}),
    row({COUNTRY: "", LEAGUE: "", BET_TYPE: "Unsupported", BET_SELECTION: "unresolved"}),
  ]);
  expect(data.diagnostics).toEqual({
    raw: 11, selections: 9, duplicatesRemoved: 2, conflicts: 1, unresolvedDates: 1,
    missingFixtureIdentities: 2, missingGeography: 1, unsupportedMarkets: 1, nonBinary: 5,
  });
  const result = filtered(data);
  expect(result.ungrouped).toBe(1);
  expect(result.groups[0]).toMatchObject({total: 8, fixtures: 5, settled: 3, wins: 2, losses: 1, pending: 1,
    outcomes: {win: 2, loss: 1, pending: 1, void: 1, push: 1, unknown: 1, conflict: 1}});
  expect(filtered(data, {minimum: 5})).toMatchObject({matching: 1, excluded: 1, groups: []});
  expect(filtered(data, {minimum: 3}).groups).toHaveLength(1);
});

test("normalizes competition identity, provides exact and family market scopes, and keeps ambiguous picks apart", () => {
  const data = report([
    row(), row({DATE: date(2), COUNTRY: " za ", LEAGUE: " PREMIER "}),
    row({COUNTRY: "GB"}), row({BET_SELECTION: "Away Win", RESULT: "Loss"}),
    ...["1X", "X2", "12", "Unclear"].map(BET_SELECTION => row({BET_TYPE: "Double Chance", BET_SELECTION})),
    ...["Over 1.5", "Over 2.5", "Under 1.5", "Under 2.5"].map(BET_TYPE => row({BET_TYPE, BET_SELECTION: BET_TYPE})),
  ]);
  expect(data.leagues.size).toBe(2);
  const group = filtered(data, {country: "za", search: " PREmIer "}).groups[0];
  const details = performanceDetails(group.selections);
  expect(details.families.map(item => [item.label, item.settled])).toEqual([
    ["Ambiguous or unsupported", 1], ["Double Chance", 3], ["Over/Under", 4], ["Straight Win", 3],
  ]);
  expect(details.exact.reduce((count, item) => count + item.total, 0)).toBe(group.total);
  expect(details.families.reduce((count, item) => count + item.total, 0)).toBe(group.total);
  for (const label of ["Straight Win — Home", "Straight Win — Away", "Double Chance — 1X", "Double Chance — X2",
    "Double Chance — 12", "Over 1.5", "Over 2.5", "Under 1.5", "Under 2.5"]) {
    const result = filtered(data, {country: "za", market: option(data, 1, label)});
    expect(result.groups[0].settled).toBe(label === "Straight Win — Home" ? 2 : 1);
  }
  const dc = filtered(data, {market: option(data, 0, "Double Chance")}).groups[0];
  expect(dc).toMatchObject({total: 3, fixtures: 1, settled: 3});
  expect(performanceDetails(dc.selections).families).toHaveLength(1);
});

test("uses settled denominators and standard Wilson, and leaves empty settled rates unavailable", () => {
  const rows = Array.from({length: 10}, (_, index) => row({DATE: date(index + 1), RESULT: index < 8 ? "Win" : "Loss"}));
  const data = report([...rows, row({COUNTRY: "GB", RESULT: "Push"})]);
  const groups = filtered(data).groups;
  expect(groups.find(group => group.country === "gb")).toMatchObject({settled: 0, rate: null, wilson: null});
  const group = groups.find(group => group.country === "za");
  expect(group.rate).toBe(80);
  expect(group.wilson).toBeCloseTo(49.0157, 3);
  expect(filtered(data, {minimum: 10}).groups).toHaveLength(1);
});

test("date ranges use the latest settled fixture, exclude unresolved dates, and validate custom limits", () => {
  const data = report([
    row({DATE: "2026-09-01"}), row({DATE: "2026-09-02"}), row({DATE: "2026-10-01", RESULT: "Loss"}),
    row({DATE: "2026-11-01", RESULT: "Pending"}), row({DATE: "unresolved"}),
  ]);
  expect(data.referenceDate).toBe("2026-10-01");
  expect(performanceDateRange({days: "30"}, data.referenceDate)).toEqual({from: "2026-09-02", to: "2026-10-01"});
  expect(filtered(data).groups[0]).toMatchObject({fixtures: 4, total: 5, settled: 4});
  const recent = filtered(data, {days: "30"});
  expect(recent.groups[0]).toMatchObject({settled: 2, wins: 1, losses: 1});
  expect(recent.diagnostics).toMatchObject({unresolvedDates: 0, excludedDates: 1});
  expect(filtered(data, {days: "custom", from: "2026-09-01", to: "2026-09-01"}).groups[0].settled).toBe(1);
  expect(filtered(data, {days: "custom", from: "2026-10-01", to: "2026-09-01"})).toMatchObject({diagnostics: null, error: expect.any(String)});
  expect(performanceDateRange({days: "custom", from: "2026-02-30", to: "2026-03-01"})).toHaveProperty("error");
  expect(performanceDateRange({days: "30"}, null)).toHaveProperty("error");
});

test("calculates recent windows from dated selections with deterministic same-day ties", () => {
  const rows = Array.from({length: 55}, (_, index) => row({DATE: date(index + 1), RESULT: index < 30 ? "Loss" : "Win"}));
  rows.push(row({DATE: date(55), BET_SELECTION: "Away Win", RESULT: "Loss"}), row({DATE: "bad", RESULT: "Loss"}));
  const details = selections => performanceDetails(filtered(report(selections)).groups[0].selections);
  expect(details(rows)).toMatchObject({unresolvedDates: 1, ambiguousDays: 1, recent: [
    {limit: 10, settled: 10, wins: 9, losses: 1, rate: 90},
    {limit: 20, settled: 20, wins: 19, losses: 1, rate: 95},
    {limit: 50, settled: 50, wins: 25, losses: 25, rate: 50},
  ]});
  expect(details([...rows].reverse())).toEqual(details(rows));
  expect(details(rows.slice(0, 3)).recent[2].settled).toBe(3);
});

test("country totals use underlying rows and retain smaller competitions and missing leagues", () => {
  const data = report([
    ...Array.from({length: 30}, (_, index) => row({DATE: date(index + 1)})),
    row({LEAGUE: "Cup", RESULT: "Loss"}), row({LEAGUE: "", RESULT: "Loss"}),
  ]);
  const filteredCountry = filtered(data, {view: "countries", search: "cup", minimum: 30});
  const group = filteredCountry.groups[0];
  expect(group).toMatchObject({total: 32, settled: 32, fixtures: 31, rate: 93.75});
  const details = performanceDetails(group.selections, data.leagues);
  expect(details.leagues.map(item => [item.label, item.settled])).toEqual([
    ["Cup", 1], ["League not recorded", 1], ["Premier", 30],
  ]);
  expect(details.leagues.reduce((count, item) => count + item.wins, 0)).toBe(group.wins);
  expect(filtered(data, {minimum: 30})).toMatchObject({matching: 2, excluded: 1});
});

test("qualifies before paginating, sorts numbers and breaks ties with stable keys", () => {
  const data = report(["Gamma", "Bravo", "Alpha", "Delta"].flatMap((LEAGUE, index) =>
    Array.from({length: [12, 5, 5, 1][index]}, (_, day) => row({LEAGUE, DATE: date(day + 1)}))));
  const result = filtered(data, {minimum: 5});
  expect(result).toMatchObject({available: 4, matching: 4, excluded: 1});
  expect(performancePage(result.groups, performanceDefaultSort, 1, 2).rows.map(group => group.leagueLabel)).toEqual(["Gamma", "Alpha"]);
  expect(performancePage(result.groups, {key: "settled", direction: "asc"}, 1, 2).rows.map(group => group.leagueLabel)).toEqual(["Alpha", "Bravo"]);
  expect(performancePage(result.groups, performanceDefaultSort, 10, 2)).toMatchObject({page: 2, offset: 2, rows: [{leagueLabel: "Bravo"}]});
});
