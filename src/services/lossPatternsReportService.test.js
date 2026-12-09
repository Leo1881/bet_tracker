import { prepareDashboardHistory } from "./dashboardService";
import {
  classifyHistoricalLoss, groupLossReport, lossDefaults, lossDiagnostics, lossStats, pageLossGroups,
  prepareLossReport, recentLossSelections, scopeLossReport, wilsonLossInterval,
} from "./lossPatternsReportService";

const row = (overrides = {}) => ({
  DATE: "2026-10-01", BET_ID: "2026/10/01 - 1", COUNTRY: "ZA", LEAGUE: "Premier",
  HOME_TEAM: "United", AWAY_TEAM: "City", HOME_SCORE: 0, AWAY_SCORE: 1,
  BET_TYPE: "Win", BET_SELECTION: "Home Win", TEAM_INCLUDED: "City", RESULT: "Loss", ...overrides,
});
const goals = (label, overrides = {}) => row({BET_TYPE: label, BET_SELECTION: label, ...overrides});
const date = day => new Date(Date.UTC(2026, 9, day)).toISOString().slice(0, 10);
const prepare = rows => prepareLossReport(prepareDashboardHistory(rows), rows);
const scope = (report, filters = {}) => scopeLossReport(report, {...lossDefaults, ...filters});
const group = (records, filters = {}) => groupLossReport(records, {...lossDefaults, minimum: 1, ...filters});

test("canonicalizes shared records and keeps original reason variants without recounting losses", () => {
  const report = prepare([
    row({REASON: "Late goal"}),
    row({DATE: "1-Oct", BET_ID: "2026/10/01 - 2", COUNTRY: " za ", HOME_TEAM: " united ", BET_SELECTION: "1", REASON: "late  goal"}),
    row({REASON: "Red card"}), goals("Over 2.5"), goals("Under 2.5", {RESULT: "Win"}),
    row({DATE: date(2)}), row({DATE: date(2), RESULT: "Win"}),
    ...["Pending", "Void", "Push", "Unknown"].map((RESULT, i) => row({DATE: date(i + 3), RESULT})),
  ]);
  expect(report.diagnostics).toMatchObject({raw: 11, canonical: 8, duplicates: 3, conflicts: 1,
    pending: 1, void: 1, push: 1, unknown: 1, missingReasons: 1, multipleReasons: 1});
  expect(lossStats(report.records)).toMatchObject({sample: 3, wins: 1, losses: 2, losingFixtures: 1});
  const reasons = group(report.records, {view: "reasons"});
  expect(reasons.rows.map(item => [item.label, item.losses, item.displayRate])).toEqual([
    ["Multiple annotations · Late goal / Red card", 1, null], ["No recorded reason", 1, null],
  ]);
  expect(report.records[0].mechanism.label).toContain("One-goal defeat");
  expect(report.records[0].reasons).toHaveLength(2);
});

test("attributes exact SW, DC and totals to actual teams and separates team identities by geography", () => {
  const report = prepare([
    row(), row({BET_SELECTION: "Away Win"}),
    ...["1X", "X2", "12"].map(BET_SELECTION => row({BET_TYPE: "Double Chance", BET_SELECTION})),
    goals("Over 1.5"), goals("Over 2.5"), goals("Under 2.5"),
    row({COUNTRY: "GB"}), row({LEAGUE: "Cup"}),
    row({DATE: date(2), HOME_TEAM: "City", AWAY_TEAM: "United", BET_SELECTION: "Away Win"}),
    row({BET_SELECTION: "ambiguous"}),
  ]);
  const all = scope(report).records;
  expect(report.diagnostics.unattributed).toBe(1);
  expect(all[0].participants).toMatchObject([{name: "United", venue: "home"}]);
  expect(all[1].participants).toMatchObject([{name: "City", venue: "away"}]);
  expect(all[2].participants[0].name).toBe("United");
  expect(all[3].participants[0].name).toBe("City");
  expect(all[4].participants.map(item => item.venue)).toEqual(["home", "away"]);
  expect(all[5].participants).toHaveLength(2);
  expect(group(all, {view: "teams"}).rows.filter(item => item.label === "United")).toHaveLength(3);
  const away = scope(report, {venue: "away", search: " uNiTeD "}).records;
  expect(away).toHaveLength(1);
  expect(away[0].date).toBe(date(2));
  expect(group(all, {marketType: "exact"}).rows.map(item => item.label)).toEqual(expect.arrayContaining(["Over 1.5", "Over 2.5", "Under 2.5"]));
});

test("keeps straight-win references separate from explicit non-SW prices and excludes ambiguous or invalid evidence", () => {
  const report = prepare([
    row({ODDS1: "1,80", ODDS2: "4.20"}),
    row({BET_SELECTION: "Away Win", ODDS1: "1.80", ODDS2: "4.20"}),
    goals("Over 2.5", {ODDS1: "1.80", ODDS2: "4.20"}),
    goals("Under 2.5", {SELECTION_ODDS: "2.05", ODDS1: "1.80"}),
    row({DATE: date(2), ODDS1: "1.50"}),
    row({DATE: date(2), ODDS1: "1.55"}),
    row({DATE: date(3), ODDS1: "1.50garbage"}),
    row({DATE: date(4), BET_SELECTION: "ambiguous", ODDS1: "1.50"}),
    row({DATE: date(5), BET_TYPE: "Double Chance", BET_SELECTION: "1X", ODDS1: "1.50"}),
  ]);
  expect(report.records.map(record => record.odds.price)).toEqual([1.8, 4.2, null, 2.05, null, null, null, null]);
  expect(report.records[0].odds.source).toBe("Straight-win side odds");
  expect(report.records[3].odds.source).toBe("Recorded selection odds");
  expect(report.diagnostics).toMatchObject({missingOdds: 2, invalidOdds: 1, ambiguousOdds: 2});
  const odds = group(report.records, {view: "odds"});
  expect(odds.rows.map(item => item.label)).toEqual(["Straight Win — Home", "Straight Win — Away", "Under 2.5"]);
  expect(odds.coverage.find(item => item.label === "Over 2.5")).toMatchObject({sample: 1, covered: 0});
});

test("strict verified scorelines exclude conflicting, incomplete, malformed and missing scores", () => {
  const report = prepare([
    row(), goals("Over 2.5", {HOME_SCORE: 1}),
    row({DATE: date(2), MATCH_STATUS: "abandoned"}),
    row({DATE: date(3), HOME_SCORE: "2x"}),
    row({DATE: date(4), HOME_SCORE: ""}),
    row({DATE: date(5), HOME_SCORE: "0", AWAY_SCORE: "0"}),
    goals("Over 0.5", {DATE: date(5), HOME_SCORE: "0", AWAY_SCORE: "0"}),
    row({DATE: date(6), HOME_SCORE: 3, AWAY_SCORE: 1}),
  ]);
  expect(report.diagnostics).toMatchObject({conflictingScores: 2, incompleteScores: 1, invalidScores: 1, missingScores: 1, inconsistentLosses: 1});
  expect(group(report.records, {view: "scores", scoreView: "scorelines"}).rows).toMatchObject([
    {label: "0–0", sample: 2, fixtures: 1, losingFixtures: 1},
    {label: "3–1", sample: 1, fixtures: 1, losingFixtures: 1},
  ]);
});

test.each([
  ["Win", "Home Win", [0,0], "Draw", false],
  ["Win", "Home Win", [0,1], "One-goal defeat", false],
  ["Win", "Away Win", [4,1], "Defeat by two or more", false],
  ["Double Chance", "1X", [1,3], "Away victory", false],
  ["Double Chance", "X2", [3,1], "Home victory", false],
  ["Double Chance", "12", [0,0], "Draw", false],
  ["Double Chance", "X2", [0,0], "Score indicates a win", true],
  ["Over 2.5", "Over 2.5", [1,1], "Below the line", false],
  ["Under 1.5", "Under 1.5", [1,1], "Above the line", false],
  ["Over 2", "Over 2", [1,1], "Score indicates a push", true],
])("uses score-dependent mechanism for %s / %s", (BET_TYPE, BET_SELECTION, score, label, inconsistent) => {
  const normalized = prepare([row({BET_TYPE, BET_SELECTION})]).records[0];
  const mechanism = classifyHistoricalLoss(normalized, score);
  expect(mechanism).toMatchObject({label: expect.stringContaining(label), inconsistent});
  if (BET_TYPE === "Over 2.5") expect(mechanism).toMatchObject({actual: 2, line: 2.5, difference: -0.5});
});

test("monthly and recent evidence use normalized years, exclude unresolved dates and respect date scope", () => {
  const report = prepare([
    row({DATE: "1-Oct", BET_ID: "2025/10/01 - 2"}), row({DATE: "1-Oct", BET_ID: "2026/10/01 - 1"}),
    row({DATE: "1-Oct", BET_ID: ""}), row({DATE: "1-Oct", BET_ID: "invalid"}),
    ...Array.from({length: 21}, (_, index) => row({DATE: date(index + 2), RESULT: index < 10 ? "Win" : "Loss"})),
  ]);
  expect(report.diagnostics.unresolvedDates).toBe(1);
  expect(group(scope(report).records, {view: "months"}).rows.map(item => [item.label, item.sample])).toEqual([["2025-10", 1], ["2026-10", 22]]);
  const recent = recentLossSelections(report.records);
  expect(recent.periods.map(item => [item.sample, item.losses])).toEqual([[5,5],[10,10],[20,11]]);
  const restricted = scope(report, {days: "30", country: "za"});
  expect(restricted.records).toHaveLength(22);
  expect(lossDiagnostics(restricted.records).unresolvedDates).toBe(0);
  expect(scope(report, {days: "custom", from: date(5), to: date(3)}).error).toMatch(/Start date/);
});

test("Wilson handles no evidence and zero loss, and sorting uses full precision before paging", () => {
  expect(wilsonLossInterval(0, 0)).toBeNull();
  const zero = wilsonLossInterval(0, 10);
  expect(zero[0]).toBe(0);
  expect(zero[1]).toBeCloseTo(27.754, 2);
  expect(wilsonLossInterval(5, 10)).toEqual(expect.arrayContaining([expect.closeTo(23.66, 1), expect.closeTo(76.34, 1)]));
  const results = [{key:"a", rate:33.333}, {key:"b", rate:33.334}, {key:"c", rate:33.333}];
  expect(pageLossGroups(results, {key:"rate",direction:"desc"}, 1, 1).rows[0].key).toBe("b");
  expect(pageLossGroups(results.reverse(), {key:"rate",direction:"desc"}, 2, 1).rows[0].key).toBe("a");
  const report = prepare([row({RESULT: "Win"})]);
  expect(group(report.records, {minimum: 2})).toMatchObject({matching: 1, rows: []});
  expect(lossStats(report.records)).toMatchObject({losses: 0, rate: 0});
});
