import { marketVenues, wilsonLowerPercent } from "./topTeamsReportService";

export const comboDefaults = Object.freeze({
  mode: "SW", view: "individual", venue: "overall", search: "", country: "", league: "",
  primary: "", goals: "", minPrimary: 6, minGoals: 6, minJoint: 6,
  minRate: "65", days: null, limit: 35, showBlacklisted: false,
});
export const comboVenues = {overall: "Overall", home: "Home", away: "Away"};
export const jointOutcomeLabels = {
  both: "Both won", primaryOnly: "Primary only", goalsOnly: "Goals only", neither: "Neither won",
};

const modeByFamily = {"Straight Win": "SW", "Double Chance": "DC", "Over/Under": "goals"};
const clean = value => String(value ?? "").trim().replace(/\s+/g, " ");
const normalize = value => clean(value).toLowerCase();
const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const settled = outcome => outcome === "win" || outcome === "loss";
const daysBetween = (latest, earliest) => (Date.parse(latest) - Date.parse(earliest)) / 86_400_000;

export function comboSampleLabel(sample) {
  if (sample < 5) return "Insufficient sample";
  if (sample < 10) return "Very small sample";
  if (sample < 20) return "Small sample";
  if (sample < 30) return "Moderate sample";
  return "Larger sample";
}

function summarize(wins, sample, date, referenceDate) {
  return {
    wins, losses: sample - wins, sample,
    rate: sample ? 100 * wins / sample : null, wilson: wilsonLowerPercent(wins, sample),
    date, days: date ? daysBetween(referenceDate, date) : null,
  };
}

export function prepareComboReport({selections, duplicatesRemoved}) {
  const teams = new Map();
  let referenceDate = null;
  const diagnostics = {raw: selections.length + duplicatesRemoved, selections: selections.length,
    duplicatesRemoved, conflicts: 0, unresolvedDates: 0, unverifiedFixtures: 0, attributed: 0, excluded: 0, settledAttributed: 0};
  for (const selection of selections) {
    const {date, fixtureKey, row, country, countryLabel, league, leagueLabel, marketKey, marketLabel, outcome, family} = selection;
    if (outcome === "conflict") diagnostics.conflicts++;
    if (!date) diagnostics.unresolvedDates++;
    if (!fixtureKey) diagnostics.unverifiedFixtures++;
    if (settled(outcome) && date && (!referenceDate || date > referenceDate)) referenceDate = date;
    const venues = marketVenues(selection);
    const home = clean(row.HOME_TEAM ?? row.home_team);
    const away = clean(row.AWAY_TEAM ?? row.away_team);
    if (!fixtureKey || !marketKey || !venues.length || normalize(home) === normalize(away)) {
      diagnostics.excluded++;
      continue;
    }
    diagnostics.attributed++;
    if (settled(outcome)) diagnostics.settledAttributed++;
    for (const venue of venues) {
      const name = venue === "home" ? home : away;
      const key = JSON.stringify([country, league, normalize(name)]);
      if (!teams.has(key)) teams.set(key, {key, name, country, countryLabel, league, leagueLabel, markets: new Map()});
      const team = teams.get(key);
      if (compare(name, team.name) < 0) team.name = name;
      if (compare(countryLabel, team.countryLabel) < 0) team.countryLabel = countryLabel;
      if (compare(leagueLabel, team.leagueLabel) < 0) team.leagueLabel = leagueLabel;
      if (!team.markets.has(marketKey)) {
        team.markets.set(marketKey, {key: marketKey, label: marketLabel, mode: modeByFamily[family],
          overall: {seen: 0, fixtures: new Map()}, home: {seen: 0, fixtures: new Map()}, away: {seen: 0, fixtures: new Map()}});
      }
      const market = team.markets.get(marketKey);
      for (const group of [market.overall, market[venue]]) {
        group.seen++;
        if (settled(outcome)) group.fixtures.set(fixtureKey, {outcome, date});
      }
    }
  }

  for (const team of teams.values()) {
    for (const market of team.markets.values()) {
      for (const venue of Object.keys(comboVenues)) {
        const group = market[venue];
        let wins = 0;
        let latest = null;
        for (const {date, outcome} of group.fixtures.values()) {
          if (outcome === "win") wins++;
          if (!latest || date > latest) latest = date;
        }
        group.stats = summarize(wins, group.fixtures.size, latest, referenceDate);
      }
    }
  }
  return {teams: [...teams.values()], referenceDate, diagnostics};
}

export function comboOptions(teams, country, mode) {
  const countries = new Map();
  const leagues = new Map();
  const primary = new Map();
  const goals = new Map();
  const sorted = values => [...values].sort((a, b) => a[1].localeCompare(b[1]) || compare(a[0], b[0]));
  for (const team of teams) {
    countries.set(team.country, team.countryLabel);
    if (country && country === team.country) leagues.set(team.league, team.leagueLabel);
    for (const market of team.markets.values()) {
      if (market.mode === mode) primary.set(market.key, market.label);
      if (market.mode === "goals") goals.set(market.key, market.label);
    }
  }
  return {countries: sorted(countries), leagues: sorted(leagues), primary: sorted(primary), goals: sorted(goals)};
}

export function comboPairEvidence(primary, goals, venue, referenceDate) {
  const primaryGroup = primary[venue];
  const goalsGroup = goals[venue];
  const distribution = {both: 0, primaryOnly: 0, goalsOnly: 0, neither: 0};
  let sample = 0;
  let latest = null;
  const smaller = primaryGroup.fixtures.size <= goalsGroup.fixtures.size ? primaryGroup : goalsGroup;
  for (const key of smaller.fixtures.keys()) {
    const p = primaryGroup.fixtures.get(key);
    const g = goalsGroup.fixtures.get(key);
    if (!p || !g) continue;
    const pWon = p.outcome === "win";
    const gWon = g.outcome === "win";
    const bucket = pWon ? (gWon ? "both" : "primaryOnly") : (gWon ? "goalsOnly" : "neither");
    distribution[bucket]++;
    sample++;
    if (!latest || p.date > latest) latest = p.date;
  }
  const a = primaryGroup.stats.wilson;
  const b = goalsGroup.stats.wilson;
  const individualScore = a === null || b === null ? null : a + b > 0 ? 2 * a * b / (a + b) : 0;
  return {
    primary: primaryGroup.stats, goals: goalsGroup.stats,
    joint: {...summarize(distribution.both, sample, latest, referenceDate), distribution}, individualScore,
  };
}

export function comboQualification(evidence, filters) {
  const {primary, goals, joint} = evidence;
  const individualReasons = [];
  const jointReasons = [];
  const minRate = Number(filters.minRate);
  const validRate = filters.minRate !== "" && Number.isFinite(minRate) && minRate >= 0 && minRate <= 100;
  if (!validRate) individualReasons.push("Enter a historical success threshold from 0% to 100%.");
  for (const [label, stats, minimum] of [["Primary", primary, filters.minPrimary], ["Goals", goals, filters.minGoals]]) {
    if (stats.sample < minimum) individualReasons.push(`${label} market needs ${minimum} settled fixtures.`);
    if (validRate && stats.rate !== null && stats.rate < minRate) individualReasons.push(`${label} market is below ${minRate}% historical success.`);
    if (filters.days !== null && (stats.days === null || stats.days > filters.days)) {
      individualReasons.push(`${label} market has no settled activity within ${filters.days} days.`);
    }
  }
  if (joint.sample < filters.minJoint) jointReasons.push(`Joint ranking needs ${filters.minJoint} matched fixtures.`);
  if (filters.days !== null && (joint.days === null || joint.days > filters.days)) {
    jointReasons.push(`No matched activity within ${filters.days} days.`);
  }
  return {individualReasons, jointReasons};
}

function comparePairs(a, b, view) {
  return view === "joint"
    ? (b.evidence.joint.wilson ?? -1) - (a.evidence.joint.wilson ?? -1) ||
      b.evidence.joint.sample - a.evidence.joint.sample || compare(a.key, b.key)
    : (b.evidence.individualScore ?? -1) - (a.evidence.individualScore ?? -1) ||
      Math.min(b.evidence.primary.sample, b.evidence.goals.sample) - Math.min(a.evidence.primary.sample, a.evidence.goals.sample) ||
      compare(a.key, b.key);
}

export function rankCombos(report, filters, isTeamBlacklisted) {
  const excluded = {individual: 0, joint: 0, blacklist: 0};
  const ranked = [];
  let matching = 0;
  const search = normalize(filters.search);
  for (const team of report.teams) {
    if (search && !normalize(team.name).includes(search)) continue;
    if (filters.country && team.country !== filters.country) continue;
    if (filters.league && team.league !== filters.league) continue;
    const available = [...team.markets.values()].filter(market => market[filters.venue].seen);
    const primary = available.filter(market => market.mode === filters.mode && (!filters.primary || market.key === filters.primary));
    const goals = available.filter(market => market.mode === "goals" && (!filters.goals || market.key === filters.goals));
    if (!primary.length || !goals.length) continue;
    matching++;
    const pairs = primary.flatMap(p => goals.map(g => {
      const evidence = comboPairEvidence(p, g, filters.venue, report.referenceDate);
      return {key: JSON.stringify([p.key, g.key]), primary: p, goals: g, evidence, ...comboQualification(evidence, filters)};
    })).sort((a, b) => comparePairs(a, b, filters.view));
    const individual = pairs.filter(pair => !pair.individualReasons.length);
    if (!individual.length) {
      excluded.individual++;
      continue;
    }
    const eligible = filters.view === "joint" ? individual.filter(pair => !pair.jointReasons.length) : individual;
    if (!eligible.length) {
      excluded.joint++;
      continue;
    }
    const blacklisted = isTeamBlacklisted(team.name);
    if (blacklisted && !filters.showBlacklisted) {
      excluded.blacklist++;
      continue;
    }
    ranked.push({team, best: eligible[0], pairs, blacklisted});
  }
  ranked.sort((a, b) => comparePairs(a.best, b.best, filters.view) || compare(a.team.key, b.team.key));
  return {matching, excluded, qualifying: ranked.length, rows: filters.limit === null ? ranked : ranked.slice(0, filters.limit)};
}
