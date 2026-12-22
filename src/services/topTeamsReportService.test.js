import { prepareDashboardHistory } from "./dashboardService";
import { getTopTeamsByBestMarket } from "./analyticsService";
import {
  topTeamBadges, topTeamKey, limitTopTeams, prepareTopTeamsReport, rankTopTeams, topTeamsDefaults,
  topTeamsDefaultSort, topTeamsFilterOptions, topTeamsQualification, wilsonLowerPercent,
} from "./topTeamsReportService";

const row = (values = {}) => ({
  DATE: "2026-10-01", BET_ID: "2026/09/30 - 1", COUNTRY: "ZA", LEAGUE: "Premier",
  HOME_TEAM: "United", AWAY_TEAM: "City", TEAM_INCLUDED: "United",
  BET_TYPE: "Win", BET_SELECTION: "Home Win", RESULT: "Win", ...values,
});
const date = day => new Date(Date.UTC(2026, 8, day)).toISOString().slice(0, 10);
const rowsFor = (count, values = {}, start = 1) =>
  Array.from({length: count}, (_, index) => row({DATE: date(index + start), ...values}));
const prepared = (rows, blacklist) => prepareTopTeamsReport(prepareDashboardHistory(rows).selections, blacklist);
const filters = overrides => ({...topTeamsDefaults, ...overrides});
const market = (report, name, label) => report.teams.find(team => team.name === name)?.markets.find(group => group.label === label);

test("deduplicates across slips and excludes conflicts and unsettled outcomes from every calculation", () => {
  const data = [
    row(),
    row({DATE: "1-Oct", BET_ID: "2026/10/01 - 82", HOME_TEAM: " united ", BET_SELECTION: "1", RESULT: " WIN "}),
    row({DATE: "2026-10-02", RESULT: "Loss"}),
    row({DATE: "2026-10-02", BET_ID: "2026/10/01 - 83"}),
    ...["Pending", "Void", "Push", "Unknown"].map((RESULT, index) => row({DATE: date(index), RESULT})),
  ];
  const history = prepareDashboardHistory(data);
  const report = prepareTopTeamsReport(history.selections);
  expect(history.duplicatesRemoved).toBe(2);
  expect(report.conflicts).toBe(1);
  expect(market(report, "United", "Straight Win — Home").stats.overall).toMatchObject({
    fixtures: 1, sample: 1, wins: 1, losses: 0, winRate: 100, recent: [{sample: 1}, {sample: 1}, {sample: 1}],
  });
});

test("attributes specific Straight Win, Double Chance and goals selections to the correct teams and venues", () => {
  const rows = [
    row(), row({BET_SELECTION: "away win", RESULT: "Loss"}),
    row({BET_TYPE: "Double Chance", BET_SELECTION: "United or Draw", RESULT: "Loss"}),
    row({BET_TYPE: "Double Chance", BET_SELECTION: "X2"}),
    row({BET_TYPE: "Double Chance 12", BET_SELECTION: ""}),
    ...["Over 1.5", "Over 2.5", "Over 3.5", "Over 4.5", "Under 1.5", "Under 2.5", "Under 3.5", "Under 4.5", "Under 5.5"]
      .map(BET_TYPE => row({BET_TYPE, BET_SELECTION: BET_TYPE})),
    row({BET_SELECTION: "Draw"}),
    row({BET_SELECTION: "Some other team"}),
    row({BET_TYPE: "Double Chance", BET_SELECTION: "unrecognised"}),
    row({HOME_TEAM: "City", BET_TYPE: "Over 7.5", BET_SELECTION: "Over 7.5"}),
  ];
  const report = prepared(rows);
  const united = report.teams.find(team => team.name === "United");
  const city = report.teams.find(team => team.name === "City");
  expect(report.excludedAttribution).toBe(4);
  expect(united.markets.map(entry => entry.label)).toEqual([
    "Double Chance — 12", "Double Chance — 1X", "Over 1.5", "Over 2.5", "Over 3.5",
    "Over 4.5", "Straight Win — Home", "Under 1.5", "Under 2.5", "Under 3.5", "Under 4.5", "Under 5.5",
  ]);
  expect(city.markets.map(entry => entry.label)).toEqual([
    "Double Chance — 12", "Double Chance — X2", "Over 1.5", "Over 2.5", "Over 3.5",
    "Over 4.5", "Straight Win — Away", "Under 1.5", "Under 2.5", "Under 3.5", "Under 4.5", "Under 5.5",
  ]);
  expect(market(report, "City", "Straight Win — Away").stats.away).toMatchObject({sample: 1, losses: 1});
  expect(market(report, "United", "Double Chance — 1X").stats.home.losses).toBe(1);
  expect(market(report, "United", "Double Chance — 12").stats.home.wins).toBe(1);
  expect(market(report, "City", "Double Chance — 12").stats.away.wins).toBe(1);
  expect(market(report, "City", "Under 5.5").stats.away.sample).toBe(1);
});

test("venue-specific ranking and breakdowns use actual position and reconcile overall counts", () => {
  const goals = {BET_TYPE: "Over 2.5", BET_SELECTION: "Over 2.5"};
  const report = prepared([
    ...rowsFor(20, goals),
    ...rowsFor(10, {...goals, HOME_TEAM: "City", AWAY_TEAM: "United", RESULT: "Loss"}, 40),
  ]);
  const group = market(report, "United", "Over 2.5");
  expect(group.stats.overall).toMatchObject({sample: 30, fixtures: 30, wins: 20, losses: 10});
  expect(group.stats.home).toMatchObject({sample: 20, fixtures: 20, wins: 20, losses: 0});
  expect(group.stats.away).toMatchObject({sample: 10, fixtures: 10, wins: 0, losses: 10});
  expect(rankTopTeams(report, filters({search: "United", venue: "home", minimum: 20})).ranked[0].stats.sample).toBe(20);
  expect(rankTopTeams(report, filters({search: "United", venue: "away", minimum: 20})).excluded.sample).toBe(1);
  expect(rankTopTeams(report, filters({search: "United", venue: "away", minimum: 10})).ranked[0].stats.winRate).toBe(0);
});

test("search and geographic filters preserve identical names in different competitions", () => {
  const report = prepared([
    ...rowsFor(10),
    ...rowsFor(10, {COUNTRY: " ZA ", LEAGUE: "Other", HOME_TEAM: " UNITED "}),
    ...rowsFor(10, {COUNTRY: "GB", LEAGUE: "Premier"}),
  ]);
  expect(topTeamsFilterOptions(report.teams, "gb").leagues).toEqual([["premier", "Premier"]]);
  expect(rankTopTeams(report, filters({search: " uNiTeD ", minimum: 10})).matching).toBe(3);
  expect(rankTopTeams(report, filters({search: "Uni", country: "za", league: "other", minimum: 10})).ranked[0].team.country).toBe("za");
  expect(rankTopTeams(report, filters({search: "Missing"})).ranked).toEqual([]);
});

test("checks sample and market-specific activity before choosing a market, using inclusive day boundaries", () => {
  const report = prepared([
    ...rowsFor(30),
    ...rowsFor(29, {BET_TYPE: "Over 1.5", BET_SELECTION: "Over 1.5", RESULT: "Loss"}, 65),
    row({DATE: date(120), RESULT: "Pending"}),
  ]);
  expect(report.referenceDate).toBe(date(93));
  const ranked = rankTopTeams(report, filters({search: "United", days: 30, minimum: 29}));
  expect(ranked.ranked[0].market.label).toBe("Over 1.5");
  expect(rankTopTeams(report, filters({search: "United", minimum: 30, days: 30})).excluded.inactivity).toBe(1);
  expect(rankTopTeams(report, filters({search: "United", minimum: 31})).excluded.sample).toBe(1);
  expect(rankTopTeams(report, filters({search: "United", minimum: 30, days: 63})).ranked[0].market.label).toBe("Straight Win — Home");
  expect(topTeamsQualification(ranked.ranked[0].market.stats.away, filters({minimum: 10}))).toEqual({sample: false, activity: false});
});

test("recent periods use fixture dates and exact samples, with deterministic same-day ties", () => {
  const original = Array.from({length: 55}, (_, index) => row({
    DATE: date(index + 1), RESULT: index < 30 ? "Loss" : "Win",
  }));
  original.push(row({DATE: "25-Oct", BET_ID: "2026/10/20 - 1", AWAY_TEAM: "Rovers", RESULT: "Loss"}));
  original.push(row({DATE: "invalid", RESULT: "Loss"}));
  const report = prepared(original);
  const result = market(report, "United", "Straight Win — Home").stats.overall;
  expect(report).toMatchObject({referenceDate: "2026-10-25", unresolvedDates: 1});
  expect(result).toMatchObject({lastActivity: "2026-10-25", daysSinceActivity: 0, ambiguousDays: 1, sample: 57,
    recent: [{limit: 10, sample: 10, wins: 9, losses: 1, winRate: 90},
      {limit: 20, sample: 20, wins: 19, losses: 1, winRate: 95},
      {limit: 50, sample: 50, wins: 25, losses: 25, winRate: 50}]});
  expect(market(prepared([...original].reverse()), "United", "Straight Win — Home").stats.overall).toEqual(result);
});

test("computes 95% Wilson and the exact bounded composite without bonus, with unavailable recent evidence", () => {
  const rows = rowsFor(10).map((value, index) => ({...value, RESULT: index < 2 ? "Loss" : "Win"}));
  const result = market(prepared(rows), "United", "Straight Win — Home").stats.overall;
  expect(result.wilson).toBeCloseTo(49.0157, 3);
  expect(result.volume).toBe(16);
  expect(result.composite).toBeCloseTo(0.5 * result.wilson + 0.3 * 16 + 0.2 * 80);
  expect(wilsonLowerPercent(0, 20)).toBe(0);
  expect(wilsonLowerPercent(0, 0)).toBeNull();
  const many = market(prepared(rowsFor(150)), "United", "Straight Win — Home").stats.overall;
  expect(many.volume).toBe(100);
  expect(many.composite).toBeLessThanOrEqual(100);
  const missing = prepared(Array.from({length: 10}, () => row({DATE: "invalid"})));
  expect(market(missing, "United", "Straight Win — Home").stats.overall).toMatchObject({composite: null, winRate: 100, fixtures: 0});
  expect(rankTopTeams(missing, filters({minimum: 10, days: null})).excluded.missingDates).toBe(1);
  expect(rankTopTeams(prepared([]), topTeamsDefaults).ranked).toEqual([]);
});

test("ranks and sorts the entire eligible population before limiting, with deterministic ties and blacklist visibility", () => {
  const data = ["Alpha", "Bravo", "Charlie", "Delta"].flatMap(name => rowsFor(10, {HOME_TEAM: name}));
  const report = prepared(data, [{TEAM_NAME: "Alpha", REASON: "Manual review"}]);
  const base = filters({minimum: 10});
  const ranking = rankTopTeams(report, base);
  expect(ranking).toMatchObject({matching: 4, excluded: {blacklist: 1}});
  expect(limitTopTeams(ranking.ranked, topTeamsDefaultSort, 2).map(item => item.team.name)).toEqual(["Bravo", "Charlie"]);
  expect(limitTopTeams(ranking.ranked, {key: "team", direction: "desc"}, 1)[0]).toMatchObject({team: {name: "Delta"}, rank: 3});
  expect(rankTopTeams(report, {...base, showBlacklisted: true}).ranked[0].team).toMatchObject({blacklisted: true, blacklistReason: "Manual review"});
  expect(rankTopTeams(prepared([...data].reverse()), base).ranked.map(item => item.team.name)).toEqual(["Alpha", "Bravo", "Charlie", "Delta"]);
});

test("legacy Analytics and Bet Analysis ranking still groups broad markets after the report default changes", () => {
  const source = rowsFor(10, {BET_TYPE: "Over 2.5", BET_SELECTION: "Over 2.5", TEAM_INCLUDED: "Over 2.5"});
  const legacy = getTopTeamsByBestMarket(source);
  expect(legacy.find(team => team.teamName === "United")).toMatchObject({bestMarket: "Over/Under", uniqueSelections: 10});
  const report = prepared(source);
  expect(rankTopTeams(report, topTeamsDefaults).ranked).toHaveLength(2);
  expect(rankTopTeams(report, filters({minimum: 30})).ranked).toEqual([]);
  expect(getTopTeamsByBestMarket(source)).toEqual(legacy);
});

test("activity from the opposite venue cannot qualify a goals market", () => {
  const goals = {BET_TYPE: "Under 3.5", BET_SELECTION: "Under 3.5"};
  const report = prepared([
    ...rowsFor(30, goals),
    ...rowsFor(30, {...goals, HOME_TEAM: "City", AWAY_TEAM: "United"}, 130),
  ]);
  const criteria = filters({search: "United", venue: "home", minimum: 30});
  expect(rankTopTeams(report, criteria).excluded.inactivity).toBe(1);
  expect(rankTopTeams(report, {...criteria, venue: "away"}).ranked[0].stats.sample).toBe(30);
  expect(rankTopTeams(report, {...criteria, days: null}).ranked[0].stats.sample).toBe(30);
});

test("badges follow default Top Teams qualification and competition identity", () => {
  const {selections} = prepareDashboardHistory([...rowsFor(10), ...rowsFor(9, {HOME_TEAM:"B", TEAM_INCLUDED:"B"})]);
  const badges = topTeamBadges(selections);
  expect(badges.size).toBe(1);
  expect(badges.get(topTeamKey("ZA", "Premier", " United "))).toMatchObject({rank:1, wins:10, sample:10, winRate:100});
  expect(badges.has(topTeamKey("ZA", "Cup", "United"))).toBe(false);
  expect(badges.has(topTeamKey("ZA", "Premier", "United [Women]"))).toBe(false);
});
