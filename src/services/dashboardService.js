import { normalizeFixtureDate } from "../utils/fixtureDate";
import { classifyMarketFamily, extractTotalsSideAndLine } from "./marketClassificationService";

export const defaultMinimumSample = 30;
export const outcomeLabels = {
  win: "Wins", loss: "Losses", pending: "Pending", void: "Void",
  push: "Push", unknown: "Unknown", conflict: "Conflicting",
};
export const emptyDashboardFilters = {
  team: "", betType: "", betSelection: "", country: "", league: "",
  result: "", minWinRate: "", maxWinRate: "",
};

const clean = value => String(value ?? "").trim().replace(/\s+/g, " ");
const normalize = value => clean(value).toLowerCase();
const keyOf = (...values) => JSON.stringify(values);
const compare = (left, right) => left < right ? -1 : left > right ? 1 : 0;
const settled = outcome => outcome === "win" || outcome === "loss";
const definitive = outcome => settled(outcome) || outcome === "void" || outcome === "push";
const recentLimits = [20, 50, 100];

function read(row, field) {
  return row[field] ?? row[field.toLowerCase()];
}

function normalizeOutcome(value) {
  const result = normalize(value);
  if (["win", "won"].includes(result)) return "win";
  if (["loss", "lost", "lose"].includes(result)) return "loss";
  if (["void", "voided", "cancelled", "canceled"].includes(result)) return "void";
  if (["push", "pushed", "refund", "refunded"].includes(result)) return "push";
  if (!result || result === "pending") return "pending";
  return "unknown";
}

export function normalizeMarket(row, home = normalize(read(row, "HOME_TEAM")), away = normalize(read(row, "AWAY_TEAM"))) {
  const type = normalize(read(row, "BET_TYPE"));
  const pick = normalize(read(row, "BET_SELECTION"));
  const included = normalize(read(row, "TEAM_INCLUDED"));
  const family = classifyMarketFamily(type);
  const totals = extractTotalsSideAndLine({BET_SELECTION: pick.replace(/ goals$/, "")}) ??
    extractTotalsSideAndLine({BET_TYPE: type, TEAM_INCLUDED: included});

  if (totals && (family === "Over/Under" || (family === "Other" && !type))) {
    const direction = totals.side === "over" ? "Over" : "Under";
    return {family: "Over/Under", selection: `${direction} ${totals.line}`};
  }

  if (family === "Straight Win") {
    const side = pick.replace(/ win$/, "");
    if (["1", "home"].includes(side) || (side && side === home)) return {family, selection: "Home"};
    if (["2", "away"].includes(side) || (side && side === away)) return {family, selection: "Away"};
    if (["x", "draw"].includes(side)) return {family, selection: "Draw"};
    if (!pick && included && included === home) return {family, selection: "Home"};
    if (!pick && included && included === away) return {family, selection: "Away"};
  }

  if (family === "Double Chance") {
    const code = (pick.replace(/^double chance /, "") || type.replace(/^double chance ?/, "")).replace(/\s/g, "");
    if (code === "12" || ["home or away", "away or home"].includes(pick)) return {family, selection: "12"};
    const teamPick = pick || included;
    if (["1x", "x1", "home", "1"].includes(code) || (
      home && [home, "home or draw", "draw or home", `${home} or draw`, `draw or ${home}`].includes(teamPick)
    )) {
      return {family, selection: "1X"};
    }
    if (["x2", "2x", "away", "2"].includes(code) || (
      away && [away, "away or draw", "draw or away", `${away} or draw`, `draw or ${away}`].includes(teamPick)
    )) {
      return {family, selection: "X2"};
    }
  }

  return {
    family: family === "Other" ? type : family,
    selection: pick || included,
  };
}

export function canonicalHistoricalIdentity(row, index) {
  const date = normalizeFixtureDate(read(row, "DATE") ?? row.Date, read(row, "BET_ID"));
  const countryLabel = clean(read(row, "COUNTRY"));
  const leagueLabel = clean(read(row, "LEAGUE"));
  const homeLabel = clean(read(row, "HOME_TEAM"));
  const awayLabel = clean(read(row, "AWAY_TEAM"));
  const [country, league, home, away] = [countryLabel, leagueLabel, homeLabel, awayLabel].map(normalize);
  const fixtureKey = date && country && league && home && away ? keyOf(date, country, league, home, away) : null;
  const {family, selection} = normalizeMarket(row, home, away);
  const betType = normalize(family);
  const betSelection = normalize(selection);
  const marketLabel = family === "Over/Under" ? selection : [family, selection].filter(Boolean).join(" — ");
  const marketKey = betType && betSelection ? keyOf(betType, betSelection) : null;
  // Preserve rows whose fixture or selection identity cannot be verified.
  const key = fixtureKey && marketKey ? keyOf(fixtureKey, marketKey) : keyOf(index);
  return {key, fixtureKey, marketKey, marketLabel, date, betType, betSelection,
    family, selection, country, countryLabel, league, leagueLabel, home, away, homeLabel, awayLabel};
}

export function prepareDashboardHistory(rows) {
  const groups = new Map();
  for (const [index, row] of rows.entries()) {
    const {home, away, homeLabel, awayLabel, ...identity} = canonicalHistoricalIdentity(row, index);
    const {key, country, league} = identity;
    const outcome = normalizeOutcome(read(row, "RESULT"));
    const existing = groups.get(key);
    if (existing) {
      existing.outcomes.add(outcome);
      continue;
    }
    const teamKeys = [home, away].filter(Boolean).map(team => keyOf(country, league, team));
    groups.set(key, {
      ...identity, teamKeys,
      teamLabels: [homeLabel, awayLabel].filter(Boolean),
      outcomes: new Set([outcome]), row,
    });
  }
  const selections = Array.from(groups.values(), ({outcomes, ...selection}) => {
    const resolved = [...outcomes].filter(definitive);
    const outcome = resolved.length > 1 ? "conflict"
      : resolved[0] ?? (outcomes.has("unknown") ? "unknown" : "pending");
    const conflictingOutcomes = outcome === "conflict" ? resolved.sort(compare) : null;
    return {...selection, outcome, conflictingOutcomes};
  });

  // Each settled selection contributes once to each participating team in its
  // competition. Rates measure betting selection wins for fixtures involving the team.
  const teamEvidence = new Map();
  for (const selection of selections) {
    if (!settled(selection.outcome)) continue;
    for (const key of new Set(selection.teamKeys)) {
      const evidence = teamEvidence.get(key) ?? {wins: 0, losses: 0};
      evidence.wins += Number(selection.outcome === "win");
      evidence.losses += Number(selection.outcome === "loss");
      teamEvidence.set(key, evidence);
    }
  }
  const teamRates = new Map(Array.from(teamEvidence, ([key, {wins, losses}]) => [key, 100 * wins / (wins + losses)]));
  return {selections, teamRates, duplicatesRemoved: rows.length - selections.length};
}

export function dashboardFilterOptions(selections, country) {
  const options = {team: new Map(), betType: new Map(), betSelection: new Map(), country: new Map(), league: new Map()};
  const add = (field, key, label) => {
    if (key && (!options[field].has(key) || compare(label, options[field].get(key)) < 0)) {
      options[field].set(key, label);
    }
  };
  for (const row of selections) {
    const competition = [row.leagueLabel, row.countryLabel].filter(Boolean).join(", ");
    row.teamKeys.forEach((key, index) => {
      add("team", key, competition ? `${row.teamLabels[index]} (${competition})` : row.teamLabels[index]);
    });
    add("betType", row.betType, row.family);
    add("betSelection", row.betSelection, row.selection);
    add("country", row.country, row.countryLabel);
    if (row.country === country) add("league", row.league, row.leagueLabel);
  }
  return Object.fromEntries(Object.entries(options).map(([field, values]) => [
    field, Array.from(values).sort((a, b) => a[1].localeCompare(b[1]) || compare(a[0], b[0])),
  ]));
}

export function activeDashboardFilterCount(filters) {
  return Object.keys(emptyDashboardFilters).filter(field => (filters[field] ?? "") !== "").length;
}

export function validateWinRateRange({minWinRate = "", maxWinRate = ""}) {
  const min = minWinRate === "" ? 0 : Number(minWinRate);
  const max = maxWinRate === "" ? 100 : Number(maxWinRate);
  if (![min, max].every(value => Number.isFinite(value) && value >= 0 && value <= 100)) {
    return {error: "Enter win rates from 0% to 100%."};
  }
  if (min > max) return {error: "Minimum win rate must be at most the maximum."};
  return {min, max, active: minWinRate !== "" || maxWinRate !== ""};
}

export function filterDashboardHistory({selections, teamRates}, filters) {
  const range = validateWinRateRange(filters);
  if (range.error) return [];
  const {team, betType, betSelection, country, league, result} = filters;
  const categories = {betType, betSelection, country, league, outcome: result};
  const selectedCategories = Object.entries(categories)
    .filter(([, value]) => value).map(([field, value]) => [field, normalize(value)]);
  if (!team && !range.active && selectedCategories.length === 0) return selections;
  return selections.filter(row => {
    if (team && !row.teamKeys.includes(team)) return false;
    if (selectedCategories.some(([field, value]) => row[field] !== value)) return false;
    // Without a selected team, either participant can qualify the selection.
    return !range.active || (team ? [team] : row.teamKeys).some(key => {
      const rate = teamRates.get(key);
      return rate !== undefined && rate >= range.min && rate <= range.max;
    });
  });
}

function record(wins, losses) {
  const sample = wins + losses;
  return {wins, losses, sample, winRate: sample ? 100 * wins / sample : null};
}

function rankGroups(groups, minimumSample, direction) {
  return Array.from(groups, ([key, {label, wins, losses}]) => ({
    key, label, ...record(wins, losses),
  })).filter(group => group.sample >= minimumSample).sort((a, b) =>
    direction * (a.wins * b.sample - b.wins * a.sample) ||
    b.sample - a.sample || compare(a.key, b.key),
  )[0] ?? null;
}

function addResult(groups, key, label, outcome) {
  const group = groups.get(key) ?? {label, wins: 0, losses: 0};
  if (compare(label, group.label) < 0) group.label = label;
  group.wins += Number(outcome === "win");
  group.losses += Number(outcome === "loss");
  groups.set(key, group);
}

// Dated selections use fixture, market and outcome as the deterministic
// same-day tie-break when the source provides no verified completion order.
export function compareDatedSelections(a, b) {
  return compare(a.date, b.date) ||
    compare(a.fixtureKey ?? "", b.fixtureKey ?? "") ||
    compare(a.marketKey ?? "", b.marketKey ?? "") || compare(a.outcome, b.outcome);
}

export function summarizeDashboard(selections, minimumSample = defaultMinimumSample) {
  const outcomes = Object.fromEntries(Object.keys(outcomeLabels).map(outcome => [outcome, 0]));
  const fixtures = new Set();
  const markets = new Map();
  const leagues = new Map();
  const dated = [];
  let unresolvedDates = 0;
  let unverifiedFixtures = 0;
  for (const row of selections) {
    outcomes[row.outcome]++;
    if (row.fixtureKey) fixtures.add(row.fixtureKey);
    else unverifiedFixtures++;
    if (!row.date) unresolvedDates++;
    if (!settled(row.outcome)) continue;
    if (row.date) dated.push(row);
    if (row.marketKey) addResult(markets, row.marketKey, row.marketLabel, row.outcome);
    if (row.country && row.league) {
      addResult(leagues, keyOf(row.country, row.league), `${row.leagueLabel} (${row.countryLabel})`, row.outcome);
    }
  }

  // Sheet history provides fixture dates. Break same-day ties by selection identity
  // (and outcome for incomplete identities) without implying completion order.
  dated.sort(compareDatedSelections);
  let longestStreak = 0;
  let streak = 0;
  const ambiguousDays = new Set();
  dated.forEach((row, index) => {
    if (row.date === dated[index - 1]?.date) ambiguousDays.add(row.date);
    streak = row.outcome === "win" ? streak + 1 : 0;
    longestStreak = Math.max(longestStreak, streak);
  });
  const recent = recentLimits.map(limit => {
    const window = dated.slice(-limit);
    const wins = window.filter(row => row.outcome === "win").length;
    return {limit, ...record(wins, window.length - wins)};
  });

  return {
    total: selections.length, fixtures: fixtures.size, outcomes,
    unresolvedDates, unverifiedFixtures, ambiguousDays: ambiguousDays.size,
    overall: record(outcomes.win, outcomes.loss), recent,
    longestStreak: dated.length ? longestStreak : null,
    bestMarket: rankGroups(markets, minimumSample, -1),
    worstLeague: rankGroups(leagues, minimumSample, 1),
  };
}
