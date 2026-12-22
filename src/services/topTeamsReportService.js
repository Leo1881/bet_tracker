import { compareDatedSelections } from "./dashboardService";
import { teamsMatch } from "../utils/teamNameUtils";

export const topTeamsDefaults = Object.freeze({
  search: "", country: "", league: "", market: "", venue: "overall",
  minimum: 10, days: 90, limit: 60, showBlacklisted: false,
});
export const topTeamsDefaultSort = Object.freeze({key: "rank", direction: "asc"});
export const topTeamsVenues = {overall: "All venues", home: "Home", away: "Away"};
const windows = [10, 20, 50];
const dayMilliseconds = 86_400_000;
const isSettled = ({outcome}) => outcome === "win" || outcome === "loss";
const compareText = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const clean = value => String(value ?? "").trim().replace(/\s+/g, " ");
const normalize = value => clean(value).toLowerCase();

export function marketVenues({family, selection}) {
  if (family === "Straight Win") {
    if (selection === "Home") return ["home"];
    if (selection === "Away") return ["away"];
  }
  if (family === "Double Chance") {
    if (selection === "1X") return ["home"];
    if (selection === "X2") return ["away"];
    if (selection === "12") return ["home", "away"];
  }
  if (family === "Over/Under" && /^(?:Over|Under) \d+(?:\.\d+)?$/.test(selection)) {
    return ["home", "away"];
  }
  return [];
}

function winLossRecord(wins, sample) {
  return {wins, losses: sample - wins, sample, winRate: sample ? 100 * wins / sample : null};
}

export function wilsonLowerPercent(wins, sample) {
  if (!sample) return null;
  const proportion = wins / sample;
  const z = 1.96;
  const correction = z ** 2 / sample;
  const margin = z * Math.sqrt(proportion * (1 - proportion) / sample + correction / (4 * sample));
  return 100 * Math.max(0, (proportion + correction / 2 - margin) / (1 + correction));
}

function summarizeSettled(rows) {
  let wins = 0;
  let losses = 0;
  const fixtures = new Set();
  for (const row of rows) {
    if (!isSettled(row)) continue;
    if (row.outcome === "win") wins++;
    else losses++;
    if (row.fixtureKey) fixtures.add(row.fixtureKey);
  }
  return {...winLossRecord(wins, wins + losses), fixtures: fixtures.size};
}

function summarizeMarket(rows, referenceDate) {
  const settled = rows.filter(isSettled);
  const dated = settled.filter(row => row.date).sort(compareDatedSelections);
  const stats = summarizeSettled(settled);
  const lastActivity = dated.at(-1)?.date ?? null;
  const daysSinceActivity = lastActivity ? (Date.parse(referenceDate) - Date.parse(lastActivity)) / dayMilliseconds : null;
  const recent = windows.map(limit => {
    const period = dated.slice(-limit);
    return {limit, ...winLossRecord(period.filter(row => row.outcome === "win").length, period.length)};
  });
  const wilson = wilsonLowerPercent(stats.wins, stats.sample);
  const volume = Math.min(stats.wins * 2, 100);
  const recentScore = recent[0].winRate;
  const composite = recentScore === null ? null :
    Math.min(100, Math.max(0, wilson * 0.5 + volume * 0.3 + recentScore * 0.2));
  const ambiguousDays = new Set(dated.filter((row, index) => row.date === dated[index - 1]?.date).map(row => row.date)).size;
  return {
    ...stats, wilson, volume, composite, recent, lastActivity, daysSinceActivity,
    available: rows.length, unresolvedDates: settled.length - dated.length, ambiguousDays,
  };
}

export function prepareTopTeamsReport(selections, blacklist = []) {
  const teams = new Map();
  let referenceDate = null;
  let unresolvedDates = 0;
  let unresolvedSettledDates = 0;
  let excludedAttribution = 0;
  let conflicts = 0;
  for (const selection of selections) {
    if (selection.outcome === "conflict") conflicts++;
    if (!selection.date) unresolvedDates++;
    if (isSettled(selection)) {
      if (!selection.date) unresolvedSettledDates++;
      else if (!referenceDate || selection.date > referenceDate) referenceDate = selection.date;
    }
    const positions = marketVenues(selection);
    const {row, country, league, countryLabel, leagueLabel, marketKey, marketLabel} = selection;
    const home = clean(row.HOME_TEAM ?? row.home_team);
    const away = clean(row.AWAY_TEAM ?? row.away_team);
    if (!country || !league || !home || !away || normalize(home) === normalize(away) || !positions.length) {
      excludedAttribution++;
      continue;
    }
    for (const venue of positions) {
      const name = venue === "home" ? home : away;
      const key = topTeamKey(country, league, name);
      if (!teams.has(key)) {
        teams.set(key, {key, name, country, league, countryLabel, leagueLabel, markets: new Map()});
      }
      const team = teams.get(key);
      if (compareText(name, team.name) < 0) team.name = name;
      if (compareText(countryLabel, team.countryLabel) < 0) team.countryLabel = countryLabel;
      if (compareText(leagueLabel, team.leagueLabel) < 0) team.leagueLabel = leagueLabel;
      if (!team.markets.has(marketKey)) {
        team.markets.set(marketKey, {key: marketKey, label: marketLabel, home: [], away: [], overall: []});
      }
      const market = team.markets.get(marketKey);
      market[venue].push(selection);
      market.overall.push(selection);
    }
  }
  const reports = [...teams.values()].map(team => {
    // Match blacklist entries using the existing name and alias policy.
    const entry = blacklist.find(item => teamsMatch(team.name,
      typeof item === "string" ? item : item?.TEAM_NAME || item?.team_name || ""));
    return {
      ...team, blacklisted: entry !== undefined,
      blacklistReason: entry?.REASON || entry?.reason || entry?.BLACKLIST_REASON ||
        entry?.blacklist_reason || entry?.NOTE || entry?.note || "",
      overall: summarizeSettled([...team.markets.values()].flatMap(market => market.overall)),
      markets: [...team.markets.values()].map(({key, label, ...venues}) => ({
        key, label, stats: Object.fromEntries(Object.entries(venues).map(([venue, rows]) => [venue, summarizeMarket(rows, referenceDate)])),
      })).sort((a, b) => compareText(a.label, b.label)),
    };
  });
  return {teams: reports, referenceDate, conflicts, unresolvedDates, unresolvedSettledDates, excludedAttribution};
}

export function topTeamsFilterOptions(teams, country) {
  const countries = new Map();
  const leagues = new Map();
  const markets = new Map();
  const options = map => [...map].sort((a, b) => a[1].localeCompare(b[1]) || compareText(a[0], b[0]));
  for (const team of teams) {
    countries.set(team.country, team.countryLabel);
    if (!country || team.country === country) leagues.set(team.league, team.leagueLabel);
    team.markets.forEach(market => markets.set(market.key, market.label));
  }
  return {countries: options(countries), leagues: options(leagues), markets: options(markets)};
}

export function topTeamsQualification(stats, filters) {
  return {
    sample: stats.sample >= filters.minimum,
    activity: stats.daysSinceActivity !== null && (filters.days === null || stats.daysSinceActivity <= filters.days),
  };
}

function comparePerformance(a, b) {
  return b.composite - a.composite || b.wilson - a.wilson || b.winRate - a.winRate || b.sample - a.sample;
}

export function rankTopTeams(report, filters) {
  const search = normalize(filters.search);
  const excluded = {sample: 0, inactivity: 0, blacklist: 0, missingDates: 0};
  const qualified = [];
  let matching = 0;
  for (const team of report.teams) {
    if (search && !normalize(team.name).includes(search)) continue;
    if (filters.country && team.country !== filters.country) continue;
    if (filters.league && team.league !== filters.league) continue;
    const markets = team.markets.filter(market => (!filters.market || market.key === filters.market) && market.stats[filters.venue].available)
      .map(market => ({market, stats: market.stats[filters.venue]}));
    if (!markets.length) continue;
    matching++;
    const sufficient = markets.filter(({stats}) => topTeamsQualification(stats, filters).sample);
    if (!sufficient.length) {
      excluded.sample++;
      continue;
    }
    const dated = sufficient.filter(({stats}) => stats.composite !== null);
    if (!dated.length) {
      excluded.missingDates++;
      continue;
    }
    const active = dated.filter(({stats}) => topTeamsQualification(stats, filters).activity);
    if (!active.length) {
      excluded.inactivity++;
      continue;
    }
    if (team.blacklisted && !filters.showBlacklisted) {
      excluded.blacklist++;
      continue;
    }
    const best = active.sort((a, b) => comparePerformance(a.stats, b.stats) || compareText(a.market.key, b.market.key))[0];
    qualified.push({team, ...best});
  }
  qualified.sort((a, b) => comparePerformance(a.stats, b.stats) || compareText(a.team.key, b.team.key));
  return {matching, excluded, ranked: qualified.map((row, index) => ({...row, rank: index + 1}))};
}

export function limitTopTeams(ranked, sort, limit) {
  const value = row => {
    if (sort.key === "rank") return row.rank;
    if (sort.key === "team") return normalize(row.team.name);
    if (sort.key === "competition") return `${row.team.country} — ${row.team.league}`;
    if (sort.key === "market") return row.market.label;
    if (sort.key === "recent") return row.stats.recent[0].winRate;
    return row.stats[sort.key];
  };
  const direction = sort.direction === "asc" ? 1 : -1;
  const sorted = [...ranked].sort((a, b) => direction * compareText(value(a), value(b)) || a.rank - b.rank);
  return limit === null ? sorted : sorted.slice(0, limit);
}

export function topTeamKey(country, league, name) {
  return JSON.stringify([country, league, name].map(normalize));
}

export function topTeamBadges(selections, blacklist) {
  const report = prepareTopTeamsReport(selections, blacklist);
  const {ranked} = rankTopTeams(report, topTeamsDefaults);
  const visible = limitTopTeams(ranked, topTeamsDefaultSort, topTeamsDefaults.limit);
  return new Map(visible.map(({team, rank, market, stats}) => [
    team.key, {rank, market: market.label, wins: stats.wins, sample: stats.sample, winRate: stats.winRate},
  ]));
}
