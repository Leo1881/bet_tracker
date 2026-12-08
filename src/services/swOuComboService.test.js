import { prepareDashboardHistory } from "./dashboardService";
import { comboDefaults, comboPairEvidence, comboSampleLabel, prepareComboReport, rankCombos } from "./swOuComboService";

const row = (values = {}) => ({
  DATE: "2026-09-01", BET_ID: "2026/08/31 - 1", COUNTRY: "ZA", LEAGUE: "Premier",
  HOME_TEAM: "United", AWAY_TEAM: "City", TEAM_INCLUDED: "City",
  BET_TYPE: "Win", BET_SELECTION: "Home Win", RESULT: "Win", ...values,
});
const goal = (overrides = {}) => row({BET_TYPE: "Over 2.5", BET_SELECTION: "Over 2.5", ...overrides});
const day = i => new Date(Date.UTC(2026, 8, i + 1)).toISOString().slice(0, 10);
const report = rows => prepareComboReport(prepareDashboardHistory(rows));
const filters = (overrides = {}) => ({...comboDefaults, ...overrides});
const rank = (data, overrides = {}, blacklist = () => false) => rankCombos(data, filters(overrides), blacklist);
const team = (data, name) => data.teams.find(item => item.name === name);
const market = (item, label) => [...item.markets.values()].find(entry => entry.label === label);

test("normalizes equivalent dates and cross-slip duplicates while keeping different years separate", () => {
  const data = report([
    row(), row({DATE: "1-Sep", BET_ID: "2026/08/31 - 2", BET_SELECTION: "1", HOME_TEAM: " united "}),
    goal({DATE: "2026/9/1"}), goal({DATE: "1-Sep", BET_ID: "2025/08/31 - 2"}),
    goal({DATE: "1-Sep", BET_ID: "unanchored"}), row({BET_SELECTION: "Unrelated"}),
  ]);
  expect(data.diagnostics).toMatchObject({raw: 6, selections: 5, duplicatesRemoved: 1, unresolvedDates: 1, attributed: 3, excluded: 2});
  const club = team(data, "United");
  const evidence = comboPairEvidence(market(club, "Straight Win — Home"), market(club, "Over 2.5"), "overall", data.referenceDate);
  expect(evidence).toMatchObject({primary: {sample: 1}, goals: {sample: 2}, joint: {sample: 1, rate: 100}});
});

test("preserves exact outcomes and calculates all four joint outcomes from matched settled fixtures", () => {
  const pairs = [["Win", "Win"], ["Win", "Loss"], ["Loss", "Win"], ["Loss", "Loss"]];
  const rows = pairs.flatMap(([primary, goals], i) => [row({DATE: day(i), RESULT: primary}), goal({DATE: day(i), RESULT: goals})]);
  rows.push(
    row({DATE: day(4)}), goal({DATE: day(4), RESULT: "Push"}),
    goal({DATE: day(5)}), row({DATE: day(5), RESULT: "Void"}),
    row({DATE: day(6)}), row({DATE: day(6), RESULT: "Loss"}), goal({DATE: day(6)}),
    row({DATE: day(7), RESULT: "Pending"}), goal({DATE: day(7), RESULT: "Unknown"}),
    row({DATE: day(1), BET_SELECTION: "Away Win", RESULT: "Win"}),
    goal({DATE: day(1), BET_TYPE: "Under 2.5", BET_SELECTION: "Under 2.5", RESULT: "Win"}),
  );
  const data = report(rows);
  const club = team(data, "United");
  const evidence = comboPairEvidence(market(club, "Straight Win — Home"), market(club, "Over 2.5"), "overall", data.referenceDate);
  expect(data.diagnostics.conflicts).toBe(1);
  expect(evidence).toMatchObject({
    primary: {sample: 5, wins: 3, losses: 2, rate: 60},
    goals: {sample: 6, wins: 4, losses: 2},
    joint: {sample: 4, wins: 1, losses: 3, rate: 25, distribution: {both: 1, primaryOnly: 1, goalsOnly: 1, neither: 1}},
  });
  expect(evidence.joint.wilson).toBeCloseTo(4.5586, 3);
  expect(evidence.individualScore).toBeCloseTo(2 * evidence.primary.wilson * evidence.goals.wilson /
    (evidence.primary.wilson + evidence.goals.wilson));
  expect(evidence.individualScore).toBeGreaterThanOrEqual(0);
  expect(evidence.individualScore).toBeLessThanOrEqual(100);
});

test("attributes SW and each double chance code at fixture venues and counts goals for both participants", () => {
  const data = report([
    row(), row({BET_SELECTION: "Away Win"}),
    ...["1X", "X2", "12"].map(BET_SELECTION => row({BET_TYPE: "Double Chance", BET_SELECTION})),
    goal(), goal({BET_TYPE: "Over 0.5", BET_SELECTION: "Over 0.5"}),
    goal({BET_TYPE: "Under 3.5", BET_SELECTION: "Under 3.5"}),
    row({BET_SELECTION: "Draw"}), row({BET_TYPE: "Double Chance", BET_SELECTION: "Ambiguous"}),
    goal({DATE: day(1), HOME_TEAM: "City", AWAY_TEAM: "United"}),
  ]);
  const united = team(data, "United");
  const city = team(data, "City");
  expect([...united.markets.values()].map(entry => entry.label)).toEqual([
    "Straight Win — Home", "Double Chance — 1X", "Double Chance — 12", "Over 2.5", "Over 0.5", "Under 3.5",
  ]);
  expect([...city.markets.values()].map(entry => entry.label)).toEqual([
    "Straight Win — Away", "Double Chance — X2", "Double Chance — 12", "Over 2.5", "Over 0.5", "Under 3.5",
  ]);
  expect(data.diagnostics.excluded).toBe(2);
  const primary = market(united, "Double Chance — 12");
  const goals = market(united, "Over 2.5");
  expect(comboPairEvidence(primary, goals, "overall", data.referenceDate).goals.sample).toBe(2);
  expect(comboPairEvidence(primary, goals, "home", data.referenceDate).joint.sample).toBe(1);
  expect(comboPairEvidence(primary, goals, "away", data.referenceDate).joint).toMatchObject({sample: 0, rate: null, wilson: null});
});

test("qualifies exact pairs by each market and keeps individual evidence with no joint matches", () => {
  const data = report(Array.from({length: 6}, (_, i) => [
    row({DATE: day(i)}),
    goal({DATE: day(i + 7)}),
    goal({DATE: day(i), BET_TYPE: "Over 1.5", BET_SELECTION: "Over 1.5", RESULT: i < 3 ? "Win" : "Loss"}),
  ]).flat());
  const individual = rank(data);
  expect(individual.rows[0].best.goals.label).toBe("Over 2.5");
  expect(individual.rows[0].best.evidence.joint).toMatchObject({sample: 0, rate: null});
  expect(individual.rows[0].pairs.find(pair => pair.goals.label === "Over 1.5").individualReasons)
    .toContain("Goals market is below 65% historical success.");
  expect(rank(data, {view: "joint"})).toMatchObject({qualifying: 0, excluded: {joint: 1}});
  expect(rank(data, {goals: market(team(data, "United"), "Over 1.5").key}).excluded.individual).toBe(1);
  expect(rank(data, {view: "joint", minRate: "50"}).rows[0].best.goals.label).toBe("Over 1.5");
});

test("applies market-specific and joint activity independently relative to the newest settled fixture", () => {
  const data = report([
    ...Array.from({length: 6}, (_, i) => [row({DATE: day(i)}), goal({DATE: day(i)})]).flat(),
    row({DATE: "2026-12-01"}), goal({DATE: "2026-12-02"}), goal({DATE: "2026-12-30", RESULT: "Pending"}),
  ]);
  expect(data.referenceDate).toBe("2026-12-02");
  expect(rank(data, {days: 30}).qualifying).toBe(1);
  expect(rank(data, {days: 30, view: "joint"}).excluded.joint).toBe(1);
  expect(rank(data, {view: "joint"}).rows[0].best.evidence.joint.date).toBe(day(5));
  const stalePrimary = report([
    ...Array.from({length: 6}, (_, i) => [row({DATE: day(i)}), goal({DATE: day(i)})]).flat(), goal({DATE: "2026-12-02"}),
  ]);
  expect(rank(stalePrimary, {days: 30}).excluded.individual).toBe(1);
});

test("filters normalized geography and blacklist before applying deterministic rank limits", () => {
  const data = report(["Alpha", "Bravo", "Charlie"].flatMap(HOME_TEAM =>
    Array.from({length: 6}, (_, i) => [row({DATE: day(i), HOME_TEAM}), goal({DATE: day(i), HOME_TEAM})]).flat()));
  const results = rank(data, {limit: 1, country: "za", league: "premier"}, name => name === "Alpha");
  expect(results).toMatchObject({matching: 3, qualifying: 2, excluded: {blacklist: 1}});
  expect(results.rows.map(entry => entry.team.name)).toEqual(["Bravo"]);
  expect(rank(data, {limit: 1, showBlacklisted: true}, name => name === "Alpha").rows[0]).toMatchObject({team: {name: "Alpha"}, blacklisted: true});
  expect(rank(data, {search: " bRaV ", venue: "home"}).qualifying).toBe(1);
  expect(rank(data, {venue: "away"}).matching).toBe(0);
  expect(rank(report([]))).toMatchObject({matching: 0, qualifying: 0, rows: []});
  expect([0, 5, 10, 20, 30].map(comboSampleLabel)).toEqual([
    "Insufficient sample", "Very small sample", "Small sample", "Moderate sample", "Larger sample",
  ]);
});
