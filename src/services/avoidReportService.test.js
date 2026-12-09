import { prepareDashboardHistory } from "./dashboardService";
import { buildDynamicAvoidList, mergeAvoidLists, PINNED_AVOID_TEAMS } from "./avoidListService";
import {
  activeDefaultSort, avoidDefaults, avoidEvidenceDetails, avoidFixtureScores, avoidPage,
  avoidStats, evidenceDefaultSort, filterActiveAvoidList, filterAvoidEvidence, prepareAvoidHistory,
  prepareAvoidMembership, scopeAvoidEvidence, validAvoidRefresh,
} from "./avoidReportService";

const row = (overrides = {}) => ({
  DATE: "2026-10-01", BET_ID: "2026/10/01 - 1", COUNTRY: "ZA", LEAGUE: "Premier",
  HOME_TEAM: "United", AWAY_TEAM: "City", HOME_SCORE: 2, AWAY_SCORE: 1,
  BET_TYPE: "Win", BET_SELECTION: "Home Win", TEAM_INCLUDED: "United", RESULT: "Win", ...overrides,
});
const date = day => new Date(Date.UTC(2026, 9, day)).toISOString().slice(0, 10);
const prepare = rows => prepareAvoidHistory(prepareDashboardHistory(rows));
const findTeam = (report, name, country = "za") => report.teams.find(team => team.name.toLowerCase() === name && team.country === country);
const results = (report, settings = {}, membership = prepareAvoidMembership(report.teams)) => {
  const filters = {...avoidDefaults, minimum: 0, ...settings};
  return filterAvoidEvidence(scopeAvoidEvidence(report, filters), membership, filters);
};

test("deduplicates slips and separates dated fixtures, normalized identities, countries and competitions", () => {
  const report = prepare([
    row(), row({DATE: "1-Oct", BET_ID: "2026/10/01 - 10", COUNTRY: " za ", LEAGUE: " premier ", HOME_TEAM: " united "}),
    row({DATE: date(2), RESULT: "Loss"}), row({COUNTRY: "GB"}), row({LEAGUE: "Cup"}),
    row({BET_TYPE: "Over 2.5", BET_SELECTION: "Over 2.5", RESULT: "Loss"}),
    row({BET_TYPE: "Under 3.5", BET_SELECTION: "Under 3.5", RESULT: "Win"}),
  ]);
  const united = findTeam(report, "united");
  expect(report.diagnostics).toMatchObject({raw: 7, canonical: 6, duplicates: 1, fixtures: 4, mixed: 1});
  expect(report.teams.filter(team => team.name.toLowerCase() === "united")).toHaveLength(3);
  expect(avoidStats(united.selections)).toMatchObject({fixtures: 2, settled: 4, wins: 2, losses: 2, allWon: 0, allLost: 1, mixed: 1});
  const details = avoidEvidenceDetails(united, "overall");
  expect(details.exact.map(item => item.label)).toEqual(["Over 2.5", "Straight Win — Home", "Under 3.5"]);
  expect(details.families.reduce((sum, item) => sum + item.settled, 0)).toBe(4);
  expect(details.exact.reduce((sum, item) => sum + item.settled, 0)).toBe(4);
});

test("uses market-specific team attribution and actual venue without fallback", () => {
  const report = prepare([
    row(), row({BET_SELECTION: "Away Win", TEAM_INCLUDED: "United"}),
    ...["1X", "X2", "12", "Unknown pick"].map(BET_SELECTION => row({BET_TYPE: "Double Chance", BET_SELECTION})),
    row({BET_TYPE: "Over 1.5", BET_SELECTION: "Over 1.5"}),
    row({DATE: date(2), HOME_TEAM: "City", AWAY_TEAM: "United", BET_TYPE: "Under 3.5", BET_SELECTION: "Under 3.5"}),
  ]);
  expect(report.diagnostics.ambiguous).toBe(1);
  const united = findTeam(report, "united");
  const city = findTeam(report, "city");
  expect(united.selections.map(item => item.marketLabel)).toEqual([
    "Straight Win — Home", "Double Chance — 1X", "Double Chance — 12", "Over 1.5", "Under 3.5",
  ]);
  expect(city.selections.map(item => item.marketLabel)).toEqual([
    "Straight Win — Away", "Double Chance — X2", "Double Chance — 12", "Over 1.5", "Under 3.5",
  ]);
  expect(avoidEvidenceDetails(united, "away").records.map(item => item.marketLabel)).toEqual(["Under 3.5"]);
  expect(avoidEvidenceDetails(united, "away").split.map(item => item.settled)).toEqual([5, 4, 1]);
  expect(results(report, {search: "United", venue: "away", minimum: 3})).toMatchObject({matching: 1, excluded: 1, rows: []});
});

test("exposes conflicts and each non-binary class without inflating fixtures or rounding rates", () => {
  const report = prepare([
    row(), row({DATE: date(2), RESULT: "Loss"}), row({DATE: date(3), RESULT: "Win"}),
    row({DATE: date(4), RESULT: "Win"}), row({DATE: date(4), RESULT: "Loss"}),
    ...["Pending", "Void", "Push", "Unknown"].map((RESULT, index) => row({DATE: date(index + 5), RESULT})),
    row({DATE: "unresolved", RESULT: "Loss"}), row({LEAGUE: "", RESULT: "Loss"}),
  ]);
  expect(report.diagnostics).toMatchObject({conflicts: 1, nonBinary: 5, unresolvedDates: 1, missingIdentities: 2, missingFields: 1});
  const stats = avoidStats(findTeam(report, "united").selections);
  expect(stats).toMatchObject({settled: 3, fixtures: 3, nonBinary: 5, conflicts: 1,
    outcomes: {pending: 1, void: 1, push: 1, unknown: 1, conflict: 1}});
  expect(stats.lossRate).toBe(100 / 3);
  expect(avoidStats([]).lossRate).toBeNull();
});

test("uses the actual effective list and preserves overlapping source data and shared matching ambiguity", () => {
  const original = [
    ...Array.from({length: 3}, (_, index) => row({DATE: date(index + 1), AWAY_TEAM: `Rival ${index}`, RESULT: "Loss"})),
    row({COUNTRY: "GB", HOME_TEAM: "United East", TEAM_INCLUDED: "United East"}),
    row({HOME_TEAM: "Manchester United", TEAM_INCLUDED: "Manchester United"}),
  ];
  const report = prepare(original);
  const dynamic = buildDynamicAvoidList(original);
  const manual = [{TEAM_NAME: "United", note: "Owner note"}, {TEAM_NAME: "Man Utd"}, {TEAM_NAME: "FC Kairat Almaty"}];
  const effective = mergeAvoidLists(manual, dynamic);
  const membership = prepareAvoidMembership(report.teams, effective, manual, dynamic);
  expect(membership.active.map(item => item.name)).toEqual(effective.map(item => item.TEAM_NAME));
  expect(membership.active[0]).toMatchObject({source: "dynamic, manual", sample: 3, lossRate: 100, conditions: [[3, 40]]});
  expect(membership.active[0].matches).toHaveLength(3);
  expect(membership.active[1].matches).toHaveLength(2);
  expect(membership.active[2]).toMatchObject({source: "manual, pinned", sample: null, lossRate: null});
  expect(membership.ambiguous).toBe(2);
  expect(Object.fromEntries(membership.sourceCounts)).toEqual({manual: 3, dynamic: 1, pinned: 1});
  expect(filterActiveAvoidList(membership, {...avoidDefaults, source: "pinned", venue: "away", minimum: 100, days: "30"})).toHaveLength(1);
  expect(filterActiveAvoidList(membership, {...avoidDefaults, country: "za"})).toEqual([]);
  expect(results(report, {status: "active", search: "United", minimum: 1}, membership).rows).toHaveLength(3);
  expect(PINNED_AVOID_TEAMS[0].uniqueLossRate).toBe(100);
});

test("supports precise stable sorting and pagination after history, market and qualification filters", () => {
  const report = prepare(["Alpha", "Bravo", "Charlie"].flatMap((HOME_TEAM, index) =>
    Array.from({length: index === 2 ? 2 : 5}, (_, i) => row({
      HOME_TEAM, DATE: date(i + 1), RESULT: i < 2 ? "Loss" : "Win",
    }))));
  const exact = report.marketOptions[1].options[0][0];
  const data = results(report, {minimum: 3, market: exact, days: "30"});
  expect(data).toMatchObject({matching: 3, excluded: 1});
  expect(avoidPage(data.rows, evidenceDefaultSort, 1, 1).rows.map(item => item.name)).toEqual(["Alpha"]);
  expect(avoidPage([...data.rows].reverse(), evidenceDefaultSort, 2, 1).rows.map(item => item.name)).toEqual(["Bravo"]);
  const active = [{name:"A", key:"a", policy:0, lossRate:null}, {name:"B", key:"b", policy:1, lossRate:20}];
  expect(avoidPage(active, activeDefaultSort, 1, 25).rows).toEqual(active);
  expect(avoidPage(active, {key:"lossRate", direction:"asc"}, 1, 25).rows[0].name).toBe("B");
});

test("chronological periods use actual available samples and custom ranges are validated", () => {
  const report = prepare(Array.from({length: 23}, (_, index) => row({DATE: date(index + 1), RESULT: index < 15 ? "Win" : "Loss"}))
    .concat([row({DATE: "future", RESULT: "Loss"}), row({DATE: "2026-11-01", RESULT: "Pending"})]));
  expect(report.referenceDate).toBe(date(23));
  const scope = scopeAvoidEvidence(report, {...avoidDefaults, days: "custom", from: date(20), to: date(23)});
  const scoped = [...scope.byTeam.values()][0];
  expect(avoidEvidenceDetails(scoped, "overall").recent.map(item => [item.settled, item.losses])).toEqual([[4,4],[4,4],[4,4]]);
  const all = avoidEvidenceDetails(findTeam(report, "united"), "overall");
  expect(all.recent.map(item => item.settled)).toEqual([5,10,20]);
  expect(all.records[0].date).toBe("2026-11-01");
  expect(scopeAvoidEvidence(report, {...avoidDefaults, days: "custom", from: date(23), to: date(1)}).error).toMatch(/Start date/);
});

test("recorded scores are suppressed when valid recorded pairs conflict and invalid refreshes are rejected", () => {
  const source = [row(), row({HOME_SCORE: 3}), row({DATE: date(2), HOME_SCORE: "0", AWAY_SCORE: "0"})];
  const scores = avoidFixtureScores(source);
  expect([...scores.values()]).toEqual([[0, 0]]);
  expect(validAvoidRefresh(source)).toBe(true);
  expect(validAvoidRefresh([])).toBe(false);
  expect(validAvoidRefresh([row({DATE: "bad"})])).toBe(false);
  expect(validAvoidRefresh([null, row()])).toBe(false);
});
