import { compareDatedSelections, outcomeLabels } from "./dashboardService";
import { buildHistoricalMatchHistory } from "./historicalMatchService";
import { PINNED_AVOID_TEAMS } from "./avoidListService";
import { performanceDateRange } from "./performanceReportService";
import { marketVenues } from "./topTeamsReportService";
import { teamsMatch } from "../utils/teamNameUtils";
import { normalizeFixtureDate } from "../utils/fixtureDate";

export const avoidDefaults = Object.freeze({
  view: "active", source: "", country: "", league: "", search: "", venue: "overall",
  market: "", days: "", from: "", to: "", minimum: 5, status: "", pageSize: 25,
});
export const activeDefaultSort = Object.freeze({key: "policy", direction: "asc"});
export const evidenceDefaultSort = Object.freeze({key: "lossRate", direction: "desc"});
export const avoidVenues = {overall: "Overall", home: "Home", away: "Away"};

const clean = value => String(value ?? "").trim().replace(/\s+/g, " ");
const normalize = value => clean(value).toLowerCase();
const policyKey = value => String(value ?? "").trim().toLowerCase();
const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const nameOf = entry => typeof entry === "string" ? entry : entry?.TEAM_NAME ?? entry?.team_name ?? "";
const binary = row => row.outcome === "win" || row.outcome === "loss";
const familyKey = family => JSON.stringify(["family", family]);
const exactKey = key => JSON.stringify(["exact", key]);
const leagueKey = (country, league) => JSON.stringify([country, league]);
const thresholds = [[3, 40], [5, 30], [8, 25]];

export function avoidStats(selections) {
  const outcomes = Object.fromEntries(Object.keys(outcomeLabels).map(key => [key, 0]));
  const fixtures = new Map();
  for (const selection of selections) {
    outcomes[selection.outcome]++;
    if (!binary(selection)) continue;
    const previous = fixtures.get(selection.fixtureKey) ?? 0;
    fixtures.set(selection.fixtureKey, previous | (selection.outcome === "win" ? 1 : 2));
  }
  const fixtureCounts = {allWon: 0, allLost: 0, mixed: 0};
  for (const result of fixtures.values()) {
    fixtureCounts[result === 1 ? "allWon" : result === 2 ? "allLost" : "mixed"]++;
  }
  const settled = outcomes.win + outcomes.loss;
  return {
    fixtures: fixtures.size, settled, wins: outcomes.win, losses: outcomes.loss,
    nonBinary: selections.length - settled, conflicts: outcomes.conflict,
    lossRate: settled ? 100 * outcomes.loss / settled : null, outcomes,
    ...fixtureCounts,
  };
}

export function prepareAvoidHistory({selections, duplicatesRemoved}) {
  const teams = new Map();
  const families = new Map();
  const markets = new Map();
  const attributed = [];
  let referenceDate = null;
  const diagnostics = {raw: selections.length + duplicatesRemoved, canonical: selections.length, duplicates: duplicatesRemoved,
    conflicts: 0, nonBinary: 0, unresolvedDates: 0, missingIdentities: 0, missingFields: 0, ambiguous: 0};
  for (const selection of selections) {
    const {row, fixtureKey, date, country, countryLabel, league, leagueLabel, family, marketKey, marketLabel} = selection;
    const home = clean(row.HOME_TEAM ?? row.home_team);
    const away = clean(row.AWAY_TEAM ?? row.away_team);
    const venues = marketVenues(selection);
    const identical = normalize(home) === normalize(away);
    if (selection.outcome === "conflict") diagnostics.conflicts++;
    if (!binary(selection)) diagnostics.nonBinary++;
    if (!date) diagnostics.unresolvedDates++;
    if (!fixtureKey || identical) diagnostics.missingIdentities++;
    if (!home || !away || !country || !league) diagnostics.missingFields++;
    if (!venues.length || !marketKey) diagnostics.ambiguous++;
    if (!fixtureKey || identical) continue;
    if (binary(selection) && (!referenceDate || date > referenceDate)) referenceDate = date;
    if (!venues.length || !marketKey) continue;

    families.set(familyKey(family), family);
    markets.set(exactKey(marketKey), marketLabel);
    attributed.push(selection);
    for (const venue of venues) {
      const name = venue === "home" ? home : away;
      const opponent = venue === "home" ? away : home;
      const teamKey = JSON.stringify([country, league, normalize(name)]);
      if (!teams.has(teamKey)) {
        teams.set(teamKey, {key: teamKey, name, country, countryLabel, league, leagueLabel, selections: []});
      }
      const team = teams.get(teamKey);
      if (compare(name, team.name) < 0) team.name = name;
      team.selections.push({...selection, venue, opponent});
    }
  }
  const stats = avoidStats(attributed);
  const byLabel = (a, b) => compare(a[1], b[1]) || compare(a[0], b[0]);
  return {
    teams: [...teams.values()], referenceDate,
    marketOptions: [
      {label: "Market families (aggregates)", options: [...families].sort(byLabel)},
      {label: "Exact selections", options: [...markets].sort(byLabel)},
    ],
    diagnostics: {...diagnostics, attributed: attributed.length, settled: stats.settled, fixtures: stats.fixtures, mixed: stats.mixed},
  };
}

function originsFor(entry) {
  return entry?.source || "manual";
}

export function prepareAvoidMembership(teams, effective = [], manual = [], dynamic = []) {
  const originsByKey = new Map();
  for (const [rows, getSource] of [[manual, originsFor], [dynamic, item => item.source], [PINNED_AVOID_TEAMS, () => "pinned"]]) {
    for (const item of rows) {
      const key = policyKey(nameOf(item));
      const source = getSource(item);
      if (!key || !source) continue;
      if (!originsByKey.has(key)) originsByKey.set(key, new Map());
      const origins = originsByKey.get(key);
      if (!origins.has(source)) origins.set(source, item);
    }
  }
  const teamEntries = new Map();
  const active = effective.map((entry, policy) => {
    const name = nameOf(entry);
    const key = policyKey(name);
    const origins = new Map(originsByKey.get(key));
    if (entry.source && !origins.has(entry.source)) origins.set(entry.source, entry);
    const dynamicEntry = origins.get("dynamic");
    const sample = dynamicEntry?.uniqueMatches ?? null;
    const lossRate = dynamicEntry?.uniqueLossRate ?? dynamicEntry?.lossRate ?? null;
    const matches = teams.filter(team => teamsMatch(team.name, name)).map(team => team.key);
    for (const teamKey of matches) {
      if (!teamEntries.has(teamKey)) teamEntries.set(teamKey, []);
      teamEntries.get(teamKey).push(key);
    }
    const countryLabel = clean(entry.COUNTRY ?? entry.country);
    const leagueLabel = clean(entry.LEAGUE ?? entry.league);
    return {key, policy, name, countryLabel, leagueLabel, country: normalize(countryLabel), league: normalize(leagueLabel),
      source: [...origins.keys()].sort().join(", "), origins, matches, sample, lossRate,
      wins: dynamicEntry?.wins ?? null, losses: dynamicEntry?.losses ?? null,
      conditions: thresholds.filter(([min, rate]) => sample >= min && lossRate >= rate),
    };
  });
  const sourceCounts = new Map();
  for (const entry of active) {
    for (const source of entry.origins.keys()) sourceCounts.set(source, (sourceCounts.get(source) ?? 0) + 1);
  }
  return {active, teamEntries, byKey: new Map(active.map(entry => [entry.key, entry])),
    sourceCounts, ambiguous: active.filter(entry => entry.matches.length > 1).length};
}

export function avoidGeoOptions(rows, selectedCountry) {
  const countries = new Map();
  const leagues = new Map();
  for (const row of rows) {
    if (row.country) countries.set(row.country, row.countryLabel);
    if (row.league && (!selectedCountry || selectedCountry === row.country)) {
      leagues.set(leagueKey(row.country, row.league), selectedCountry ? row.leagueLabel :
        [row.leagueLabel, row.countryLabel].filter(Boolean).join(" · "));
    }
  }
  const sorted = map => [...map].sort((a, b) => compare(a[1], b[1]) || compare(a[0], b[0]));
  return {countries: sorted(countries), leagues: sorted(leagues)};
}

function matchesFilters(row, filters) {
  return (!filters.country || filters.country === row.country) &&
    (!filters.league || filters.league === leagueKey(row.country, row.league)) &&
    normalize(row.name).includes(normalize(filters.search));
}

export function filterActiveAvoidList(membership, filters) {
  return membership.active.filter(row => matchesFilters(row, filters) && (!filters.source || row.origins.has(filters.source)));
}

export function scopeAvoidEvidence(report, filters) {
  const range = performanceDateRange(filters, report.referenceDate);
  const byTeam = new Map(report.teams.map(team => {
    const selections = range.error ? [] : team.selections.filter(selection =>
      (!range.from || (selection.date && selection.date >= range.from && selection.date <= range.to)) &&
      (!filters.market || filters.market === familyKey(selection.family) || filters.market === exactKey(selection.marketKey)));
    return [team.key, {...team, selections}];
  }));
  return {byTeam, error: range.error};
}

export function filterAvoidEvidence(scope, membership, filters) {
  const rows = [];
  let matching = 0;
  const records = new Map();
  for (const team of scope.byTeam.values()) {
    if (!matchesFilters(team, filters)) continue;
    const entries = membership.teamEntries.get(team.key) ?? [];
    const status = entries.length ? "active" : "unlisted";
    if (filters.status && filters.status !== status) continue;
    const selections = team.selections.filter(item => filters.venue === "overall" || item.venue === filters.venue);
    if (!selections.length) continue;
    matching++;
    for (const item of selections) records.set(item.key, item);
    const stats = avoidStats(selections);
    if (stats.settled < filters.minimum) continue;
    rows.push({...team, ...stats, selected: selections, entries, status});
  }
  const diagnostics = scope.error ? null : avoidStats([...records.values()]);
  return {rows, matching, excluded: matching - rows.length, diagnostics};
}

export function avoidEvidenceDetails(team, venue) {
  const split = Object.entries(avoidVenues).map(([key, label]) => ({key, label,
    ...avoidStats(team.selections.filter(item => key === "overall" || item.venue === key)),
  }));
  const scoped = team.selections.filter(selection => venue === "overall" || selection.venue === venue);
  const records = [...scoped].sort((a, b) => compareDatedSelections(b, a));
  const settled = records.filter(binary);
  const recent = [5, 10, 20].map(limit => ({limit, ...avoidStats(settled.slice(0, limit))}));
  const breakdown = (keyOf, labelOf) => {
    const groups = new Map();
    for (const selection of scoped) {
      const key = keyOf(selection);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(selection);
    }
    return [...groups].map(([key, selections]) => ({key, label: labelOf(selections[0]), ...avoidStats(selections)}))
      .sort((a, b) => compare(a.label, b.label) || compare(a.key, b.key));
  };
  return {records, split, recent, overall: avoidStats(scoped),
    families: breakdown(row => row.family, row => row.family),
    exact: breakdown(row => row.marketKey, row => row.marketLabel),
  };
}

export function avoidPage(rows, sort, requested, size) {
  const direction = sort.direction === "asc" ? 1 : -1;
  const sorted = [...rows].sort((a, b) => {
    const left = sort.key === "name" ? normalize(a.name) : a[sort.key];
    const right = sort.key === "name" ? normalize(b.name) : b[sort.key];
    if (left == null && right != null) return 1;
    if (right == null && left != null) return -1;
    return direction * compare(left, right) || compare(a.key, b.key);
  });
  const pages = Math.max(1, Math.ceil(sorted.length / size));
  const page = Math.max(1, Math.min(requested, pages));
  return {rows: sorted.slice((page - 1) * size, page * size), pages, page};
}

export function avoidFixtureScores(rows) {
  const fields = ["DATE", "BET_ID", "COUNTRY", "LEAGUE", "HOME_TEAM", "AWAY_TEAM", "HOME_SCORE", "AWAY_SCORE", "RESULT"];
  const {matches} = buildHistoricalMatchHistory(rows.map(row => Object.fromEntries(fields.map(field =>
    [field, row[field] ?? row[field.toLowerCase()] ?? (field === "DATE" ? row.Date : undefined)],
  ))));
  return new Map(matches.map(match => [match.fixtureKey, [match.HOME_SCORE, match.AWAY_SCORE]]));
}

export function validAvoidRefresh(rows) {
  return Array.isArray(rows) && rows.length > 0 && rows.every(row => row && typeof row === "object" && !Array.isArray(row)) &&
    rows.some(row => normalizeFixtureDate(row.DATE ?? row.date ?? row.Date, row.BET_ID ?? row.bet_id) &&
      clean(row.HOME_TEAM ?? row.home_team) && clean(row.AWAY_TEAM ?? row.away_team));
}
