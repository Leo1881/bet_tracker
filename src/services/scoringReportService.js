import {confirmedResult} from "../utils/fixtureResult";
import { fixtureKey, parseFinalScore } from "./historicalMatchService";
import { normalizeFixtureDate } from "../utils/fixtureDate";
import { performanceDateRange } from "./performanceReportService";
import { wilsonLowerPercent } from "./topTeamsReportService";

export const scoringDefaults = Object.freeze({
  venue: "overall", country: "", league: "", search: "", minimum: 5, days: "", from: "", to: "",
  bounds: {}, pageSize: 25, goalLine: "2.5", rankMetric: "over1.5",
});
export const scoringDefaultSort = Object.freeze({key: "over1.5", direction: "desc"});
export const scoringVenues = {overall: "Overall", home: "Home", away: "Away"};
export const goalLines = [0.5, 1.5, 2.5, 3.5, 4.5, 5.5];
export const scoringMetrics = [
  ["scored", "Goals scored / fixture", "average"],
  ["conceded", "Goals conceded / fixture", "average"],
  ["total", "Total goals / fixture", "average"],
  ["over1.5", "Over 1.5", "rate"], ["over2.5", "Over 2.5", "rate"], ["over3.5", "Over 3.5", "rate"],
  ["btts", "BTTS Yes", "rate"], ["clean", "Clean sheets", "rate"], ["failed", "Failed to score", "rate"],
];
const recentSizes = [5, 10, 20];

const clean = value => String(value ?? "").trim().replace(/\s+/g, " ");
const normalize = value => clean(value).toLowerCase();
const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const competitionKey = (country, league) => JSON.stringify([country, league]);
const read = (row, field) => row[field] ?? row[field.toLowerCase()];
const absent = value => value == null || (typeof value === "string" && value.trim() === "");
const nonFinalStatus = new Set([
  "incomplete", "not started", "scheduled", "postponed", "abandoned", "cancelled", "canceled",
  "suspended", "interrupted", "in progress", "live", "halftime", "half time", "ht", "ns", "pst",
  "abd", "canc", "susp", "int", "1h", "2h", "et", "break time", "bt", "tbd",
]);

function explicitlyIncomplete(row) {
  const final = normalize(read(row, "IS_FINAL"));
  return ["false", "no", "0"].includes(final) ||
    ["FIXTURE_STATUS", "MATCH_STATUS", "MATCH_STATE"].some(field =>
      nonFinalStatus.has(normalize(read(row, field)).replace(/[_-]/g, " ")));
}

export function prepareScoringReport(rows) {
  const groups = new Map();
  const sources = [];
  const countries = new Map();
  const leagues = new Map();
  for (const row of rows) {
    const [countryLabel, leagueLabel, homeLabel, awayLabel] = ["COUNTRY", "LEAGUE", "HOME_TEAM", "AWAY_TEAM"]
      .map(field => clean(read(row, field)));
    const identity = {DATE: row.DATE ?? row.date ?? row.Date, BET_ID: read(row, "BET_ID"),
      COUNTRY: countryLabel, LEAGUE: leagueLabel, HOME_TEAM: homeLabel, AWAY_TEAM: awayLabel};
    const date = normalizeFixtureDate(identity.DATE, identity.BET_ID);
    const key = fixtureKey(identity);
    const [country, league, home, away] = [countryLabel, leagueLabel, homeLabel, awayLabel].map(normalize);
    const identicalTeams = Boolean(home && home === away);
    const missingFields = !country || !league || !home || !away;
    const homeInput = read(row, "HOME_SCORE");
    const awayInput = read(row, "AWAY_SCORE");
    const homeScore = parseFinalScore(homeInput);
    const awayScore = parseFinalScore(awayInput);
    const missing = absent(homeInput) || absent(awayInput);
    const invalid = (!absent(homeInput) && homeScore === null) || (!absent(awayInput) && awayScore === null);
    const incomplete = explicitlyIncomplete(row);
    const record = {key, date, country, league, home, away, identicalTeams, missingFields, missing, invalid, incomplete};
    sources.push(record);
    if (!key || identicalTeams) continue;
    if (!countries.has(country)) countries.set(country, countryLabel);
    const competition = competitionKey(country, league);
    if (!leagues.has(competition)) leagues.set(competition, leagueLabel);
    if (!groups.has(key)) {
      groups.set(key, {...record, countryLabel, leagueLabel, homeLabel, awayLabel, competition, pairs: new Map()});
    }
    const group = groups.get(key);
    group.invalid ||= invalid;
    group.incomplete ||= incomplete;
    if (confirmedResult(read(row, "RESULT")) && homeScore !== null && awayScore !== null) {
      group.pairs.set(JSON.stringify([homeScore, awayScore]), [homeScore, awayScore]);
    }
  }

  const fixtures = [];
  const classified = [...groups.values()].map(({pairs, ...group}) => {
    const scores = [...pairs.values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const status = scores.length > 1 ? "conflict" : group.incomplete ? "incomplete" : scores.length === 1
      ? "scored" : group.invalid ? "invalid" : "missing";
    if (status === "scored") {
      const [[homeGoals, awayGoals]] = scores;
      fixtures.push({...group, homeGoals, awayGoals, totalGoals: homeGoals + awayGoals});
    }
    return {...group, scores, status};
  });
  fixtures.sort(compareFixtures);
  const allTeams = aggregateScoringFixtures(fixtures).teams;
  const knownTeams = new Set();
  for (const group of classified) {
    for (const team of [group.home, group.away]) knownTeams.add(teamKey(group, team));
  }
  return {
    fixtures, classified, sources, countries, leagues, allTeams, available: knownTeams.size,
    referenceDate: fixtures.at(-1)?.date ?? null,
    diagnostics: scoringDiagnostics(sources, classified),
  };
}

export function scoringDiagnostics(sources, groups) {
  const identified = sources.filter(row => row.key && !row.identicalTeams).length;
  const conflicts = groups.filter(group => group.status === "conflict");
  return {
    raw: sources.length, identified: groups.length, duplicates: identified - groups.length,
    scored: groups.filter(group => group.status === "scored").length, conflicts: conflicts.length,
    missingGroups: groups.filter(group => group.status === "missing").length,
    invalidGroups: groups.filter(group => group.status === "invalid").length,
    incompleteGroups: groups.filter(group => group.status === "incomplete").length,
    missingScores: sources.filter(row => row.missing).length, invalidScores: sources.filter(row => row.invalid).length,
    unresolvedDates: sources.filter(row => !row.date).length,
    missingIdentity: sources.filter(row => !row.key || row.identicalTeams).length,
    missingFields: sources.filter(row => row.missingFields).length,
    identicalTeams: sources.filter(row => row.identicalTeams).length,
    incompleteRows: sources.filter(row => row.incomplete).length,
    conflictRecords: conflicts.sort(compareFixtures),
  };
}

export function compareFixtures(a, b) {
  return compare(a.date, b.date) || compare(a.key, b.key);
}

function teamKey(fixture, name) {
  return JSON.stringify([fixture.country, fixture.league, name]);
}

export function aggregateScoringFixtures(fixtures) {
  const teams = new Map();
  const competitions = new Map();
  for (const fixture of fixtures) {
    if (!competitions.has(fixture.competition)) competitions.set(fixture.competition, []);
    competitions.get(fixture.competition).push(fixture);
    for (const venue of ["home", "away"]) {
      const key = teamKey(fixture, fixture[venue]);
      if (!teams.has(key)) {
        teams.set(key, {key, name: fixture[venue], label: fixture[venue + "Label"], country: fixture.country,
          league: fixture.league, competition: fixture.competition,
          countryLabel: fixture.countryLabel, leagueLabel: fixture.leagueLabel, overall: [], home: [], away: []});
      }
      const team = teams.get(key);
      const home = venue === "home";
      const record = {...fixture, venue, scored: home ? fixture.homeGoals : fixture.awayGoals,
        conceded: home ? fixture.awayGoals : fixture.homeGoals, opponent: home ? fixture.awayLabel : fixture.homeLabel};
      team.overall.push(record);
      team[venue].push(record);
    }
  }
  return {teams, competitions};
}

const rate = (count, sample) => sample ? 100 * count / sample : null;

export function scoringStats(fixtures) {
  const sample = fixtures.length;
  let scored = 0;
  let conceded = 0;
  let total = 0;
  let btts = 0;
  let cleanSheets = 0;
  let failed = 0;
  const distribution = [0, 0, 0, 0, 0, 0, 0];
  for (const fixture of fixtures) {
    scored += fixture.scored;
    conceded += fixture.conceded;
    total += fixture.totalGoals;
    if (fixture.scored > 0 && fixture.conceded > 0) btts++;
    if (fixture.conceded === 0) cleanSheets++;
    if (fixture.scored === 0) failed++;
    distribution[Math.min(fixture.totalGoals, 6)]++;
  }
  const lines = Object.fromEntries(goalLines.map(line => {
    const over = distribution.slice(Math.floor(line) + 1).reduce((sum, count) => sum + count, 0);
    const under = sample - over;
    return [line, {over, under, sample, overRate: rate(over, sample), underRate: rate(under, sample),
      overWilson: wilsonLowerPercent(over, sample), underWilson: wilsonLowerPercent(under, sample)}];
  }));
  return {
    sample, lines, distribution,
    bttsYes: btts, bttsNo: sample - btts,
    cleanSheets, failedToScore: failed,
    metrics: {
      scored: sample ? scored / sample : null, conceded: sample ? conceded / sample : null, total: sample ? total / sample : null,
      "over1.5": lines[1.5].overRate, "over2.5": lines[2.5].overRate, "over3.5": lines[3.5].overRate,
      btts: rate(btts, sample), clean: rate(cleanSheets, sample), failed: rate(failed, sample),
    },
  };
}

export function scoringChronology(fixtures) {
  const dated = fixtures.filter(fixture => fixture.date).sort(compareFixtures);
  const tiedDays = new Set(dated.filter((fixture, index) => fixture.date === dated[index - 1]?.date).map(fixture => fixture.date)).size;
  const streaks = goalLines.map(line => {
    let current = 0;
    let outcome = null;
    const longest = {Over: 0, Under: 0};
    for (const fixture of dated) {
      const next = fixture.totalGoals > line ? "Over" : "Under";
      current = next === outcome ? current + 1 : 1;
      outcome = next;
      longest[next] = Math.max(longest[next], current);
    }
    return {line, current, outcome, longest};
  });
  const recent = recentSizes.map(limit => ({limit, ...scoringStats(dated.slice(-limit))}));
  return {recent, streaks, tiedDays, newest: [...dated].reverse()};
}

export function scoringTrends(recent, historical) {
  return Object.fromEntries(scoringMetrics.slice(0, 7).map(([key]) => {
    const latest = recent.metrics[key];
    const all = historical.metrics[key];
    return [key, latest === null || all === null ? null : latest - all];
  }));
}

export function scoringFilterError(bounds) {
  for (const [key, label, kind] of scoringMetrics) {
    const {min = "", max = ""} = bounds[key] ?? {};
    const upper = kind === "rate" ? 100 : Infinity;
    if ([min, max].some(value => value !== "" && (!Number.isFinite(Number(value)) || Number(value) < 0 || Number(value) > upper))) {
      return `${label} requires ${kind === "rate" ? "a percentage from 0 to 100" : "a non-negative number"}.`;
    }
    if (min !== "" && max !== "" && Number(min) > Number(max)) {
      return `${label} minimum must be at most its maximum.`;
    }
  }
  return null;
}

export function scopeScoringReport(report, filters) {
  const range = performanceDateRange(filters, report.referenceDate);
  const matchesScope = row => (!filters.country || row.country === filters.country) &&
    (!filters.league || competitionKey(row.country, row.league) === filters.league) &&
    (!range.from || (row.date && row.date >= range.from && row.date <= range.to));
  if (range.error) return {error: range.error, teams: new Map(), benchmarks: new Map(), sources: [], groups: []};
  const fixtures = report.fixtures.filter(matchesScope);
  const {teams, competitions} = aggregateScoringFixtures(fixtures);
  const benchmarks = new Map(Array.from(competitions, ([key, records]) => [
    key, scoringStats(records.map(row => ({...row, scored: row.homeGoals, conceded: row.awayGoals}))),
  ]));
  return {teams, benchmarks, sources: report.sources.filter(matchesScope), groups: report.classified.filter(matchesScope)};
}

export function scoringPopulation(scope, venue, minimum, rankMetric) {
  const rows = [];
  const populations = new Map();
  for (const team of scope.teams.values()) {
    const fixtures = team[venue];
    const stats = scoringStats(fixtures);
    const recent = scoringStats(fixtures.slice(-10));
    const row = {team, fixtures, stats, recent, rank: null, eligible: 0};
    rows.push(row);
    if (stats.sample < minimum) continue;
    if (!populations.has(team.competition)) populations.set(team.competition, []);
    populations.get(team.competition).push(row);
  }
  for (const eligible of populations.values()) {
    eligible.sort((a, b) => b.stats.metrics[rankMetric] - a.stats.metrics[rankMetric] || compare(a.team.key, b.team.key));
    for (const [index, row] of eligible.entries()) {
      const prior = eligible[index - 1];
      row.rank = prior && prior.stats.metrics[rankMetric] === row.stats.metrics[rankMetric] ? prior.rank : index + 1;
      row.eligible = eligible.length;
    }
  }
  return rows;
}

export function filterScoringPopulation(rows, filters) {
  const query = normalize(filters.search);
  const matched = rows.filter(row => row.team.name.includes(query));
  const error = scoringFilterError(filters.bounds);
  const enough = matched.filter(row => row.stats.sample >= filters.minimum);
  const active = Object.entries(filters.bounds).filter(([, {min = "", max = ""}]) => min !== "" || max !== "");
  const qualified = error ? [] : enough.filter(row => active.every(([key, {min = "", max = ""}]) => {
    const value = row.stats.metrics[key];
    return value !== null && (min === "" || value >= Number(min)) && (max === "" || value <= Number(max));
  }));
  return {matching: matched.length, insufficient: matched.length - enough.length, qualified, error};
}

export function scoringViewDiagnostics(scope, filters) {
  if (scope.error) return null;
  const query = normalize(filters.search);
  const matches = row => filters.venue === "home" ? row.home.includes(query)
    : filters.venue === "away" ? row.away.includes(query) : row.home.includes(query) || row.away.includes(query);
  return scoringDiagnostics(scope.sources.filter(matches), scope.groups.filter(matches));
}

export function scoringPage(rows, sort, goalLine, page, pageSize) {
  function value(row) {
    if (sort.key === "team") return row.team.name;
    if (sort.key === "competition") return row.team.competition;
    if (sort.key === "sample") return row.stats.sample;
    if (sort.key === "rank") return row.rank;
    if (sort.key === "wilson") return row.stats.lines[goalLine].overWilson;
    if (sort.key.startsWith("recent:")) return row.recent.metrics[sort.key.slice(7)];
    return row.stats.metrics[sort.key];
  }
  const direction = sort.direction === "asc" ? 1 : -1;
  const sorted = [...rows].sort((a, b) => {
    const left = value(a);
    const right = value(b);
    if (left === null && right !== null) return 1;
    if (right === null && left !== null) return -1;
    return direction * compare(left, right) || compare(a.team.key, b.team.key);
  });
  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const current = Math.min(page, pages);
  const offset = (current - 1) * pageSize;
  return {rows: sorted.slice(offset, offset + pageSize), page: current, pages, offset};
}
