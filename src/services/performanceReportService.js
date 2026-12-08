import { compareDatedSelections, outcomeLabels } from "./dashboardService";
import { comboSampleLabel } from "./swOuComboService";
import { marketVenues, wilsonLowerPercent } from "./topTeamsReportService";
import { normalizeFixtureDate } from "../utils/fixtureDate";

export const performanceDefaults = Object.freeze({
  view: "leagues", minimum: 30, market: "", days: "", from: "", to: "",
  search: "", country: "", pageSize: 25,
});
export const performanceDefaultSort = Object.freeze({key: "settled", direction: "desc"});
export const performanceSampleLabel = comboSampleLabel;

const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const normalize = value => String(value ?? "").trim().replace(/\s+/g, " ").toLowerCase();
const binary = row => row.outcome === "win" || row.outcome === "loss";
const familyKey = label => JSON.stringify(["family", label]);
const exactKey = key => JSON.stringify(["exact", key]);
const other = "Ambiguous or unsupported";
const missingLeague = "League not recorded";

function diagnostics(rows) {
  const result = {selections: rows.length, conflicts: 0, unresolvedDates: 0,
    missingFixtureIdentities: 0, missingGeography: 0, unsupportedMarkets: 0, nonBinary: 0};
  for (const row of rows) {
    if (row.outcome === "conflict") result.conflicts++;
    if (!row.date) result.unresolvedDates++;
    if (!row.fixtureKey) result.missingFixtureIdentities++;
    if (!row.country || !row.league) result.missingGeography++;
    if (!row.exact) result.unsupportedMarkets++;
    if (!binary(row)) result.nonBinary++;
  }
  return result;
}

function setLabel(labels, key, label) {
  if (!labels.has(key) || compare(label, labels.get(key)) < 0) labels.set(key, label);
}

export function preparePerformanceReport({selections, duplicatesRemoved}) {
  const countries = new Map();
  const leagues = new Map();
  const families = new Map();
  const markets = new Map();
  let referenceDate = null;
  const rows = selections.map(row => {
    const recognized = marketVenues(row).length > 0 || (row.family === "Straight Win" && row.selection === "Draw");
    const family = recognized ? row.family : other;
    const exact = recognized ? exactKey(row.marketKey) : "";
    const leagueKey = JSON.stringify([row.country, row.league]);
    if (row.country) setLabel(countries, row.country, row.countryLabel);
    if (row.country && row.league) setLabel(leagues, leagueKey, row.leagueLabel);
    families.set(familyKey(family), family);
    if (exact) markets.set(exact, row.marketLabel);
    if (binary(row) && row.date && (!referenceDate || row.date > referenceDate)) referenceDate = row.date;
    return {...row, leagueKey, family, exact};
  });
  const sortedLabels = labels => [...labels].sort((a, b) => a[1].localeCompare(b[1]) || compare(a[0], b[0]));
  return {
    rows, referenceDate, countries, leagues, countryOptions: sortedLabels(countries),
    marketGroups: [
      {label: "Market families (aggregates)", options: sortedLabels(families)},
      {label: "Exact market selections", options: sortedLabels(markets)},
    ],
    diagnostics: {...diagnostics(rows), duplicatesRemoved, raw: rows.length + duplicatesRemoved},
  };
}

export function performanceDateRange({days, from, to}, referenceDate) {
  if (days === "custom") {
    if (!from || !to || normalizeFixtureDate(from) !== from || normalizeFixtureDate(to) !== to) {
      return {error: "Enter a valid start and end date."};
    }
    if (from > to) return {error: "Start date must be on or before the end date."};
    return {from, to};
  }
  if (!days) return {};
  if (!referenceDate) return {error: "A dated settled selection is required for a relative period."};
  const start = new Date(referenceDate + "T00:00:00Z");
  start.setUTCDate(start.getUTCDate() - Number(days) + 1);
  return {from: start.toISOString().slice(0, 10), to: referenceDate};
}

function outcomeRecord(wins, losses) {
  const settled = wins + losses;
  return {wins, losses, settled, rate: settled ? 100 * wins / settled : null};
}

function summarize(rows) {
  const outcomes = Object.fromEntries(Object.keys(outcomeLabels).map(key => [key, 0]));
  const fixtures = new Set();
  for (const row of rows) {
    outcomes[row.outcome]++;
    if (row.fixtureKey) fixtures.add(row.fixtureKey);
  }
  const record = outcomeRecord(outcomes.win, outcomes.loss);
  return {total: rows.length, fixtures: fixtures.size, pending: outcomes.pending, outcomes,
    ...record, wilson: wilsonLowerPercent(record.wins, record.settled)};
}

function groupRows(rows, keyOf) {
  const groups = new Map();
  for (const row of rows) {
    const key = keyOf(row);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  return groups;
}

export function filterPerformanceReport(report, filters) {
  const range = performanceDateRange(filters, report.referenceDate);
  const leagues = filters.view === "leagues";
  const query = normalize(filters.search);
  const matchesSearch = row => row.country.includes(query) || row.league.includes(query);
  const matchingCountries = !leagues && query
    ? new Set(report.rows.filter(matchesSearch).map(row => row.country))
    : null;
  let excludedDates = 0;
  const rows = range.error ? [] : report.rows.filter(row => {
    if (leagues && filters.country && row.country !== filters.country) return false;
    if (query && (leagues ? !matchesSearch(row) : !matchingCountries.has(row.country))) return false;
    if (filters.market && row.exact !== filters.market && familyKey(row.family) !== filters.market) return false;
    if (!range.from) return true;
    if (!row.date) {
      excludedDates++;
      return false;
    }
    return row.date >= range.from && row.date <= range.to;
  });
  const groupable = rows.filter(row => row.country && (!leagues || row.league));
  const groups = [...groupRows(groupable, row => leagues ? row.leagueKey : row.country)].map(([key, selections]) => ({
    key, country: selections[0].country, countryLabel: report.countries.get(selections[0].country),
    league: leagues ? selections[0].league : "", leagueLabel: leagues ? report.leagues.get(key) : "",
    selections, ...summarize(selections),
  }));
  const qualified = groups.filter(group => group.settled >= filters.minimum);
  return {
    groups: qualified, available: leagues ? report.leagues.size : report.countries.size, matching: groups.length,
    excluded: groups.length - qualified.length, ungrouped: rows.length - groupable.length,
    diagnostics: range.error ? null : {...diagnostics(rows), excludedDates}, error: range.error,
  };
}

export function performancePage(groups, sort, requestedPage, pageSize) {
  const value = group => group[sort.key];
  const direction = sort.direction === "asc" ? 1 : -1;
  const sorted = [...groups].sort((a, b) => {
    const left = value(a);
    const right = value(b);
    if (left === null && right !== null) return 1;
    if (right === null && left !== null) return -1;
    return direction * compare(left, right) || compare(a.key, b.key);
  });
  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const page = Math.max(1, Math.min(pages, requestedPage));
  const offset = (page - 1) * pageSize;
  return {rows: sorted.slice(offset, offset + pageSize), pages, page, offset};
}

export function performanceDetails(selections, leagueLabels) {
  const dated = selections.filter(row => row.date && binary(row)).sort(compareDatedSelections);
  const ambiguousDays = new Set(dated.filter((row, index) => row.date === dated[index - 1]?.date).map(row => row.date)).size;
  const recent = [10, 20, 50].map(limit => {
    const period = dated.slice(-limit);
    const wins = period.filter(row => row.outcome === "win").length;
    return {limit, ...outcomeRecord(wins, period.length - wins)};
  });
  const breakdown = (keyOf, labelOf, rows = selections) =>
    [...groupRows(rows, keyOf)].map(([key, records]) => ({key, label: labelOf(key, records[0]), ...summarize(records)}))
      .sort((a, b) => compare(a.label, b.label) || compare(a.key, b.key));
  return {
    recent, ambiguousDays, unresolvedDates: selections.filter(row => !row.date && binary(row)).length,
    families: breakdown(row => row.family, key => key),
    exact: breakdown(row => row.exact, (key, row) => key ? row.marketLabel : other),
    leagues: leagueLabels ? breakdown(row => row.leagueKey, key => leagueLabels.get(key) ?? missingLeague) : null,
  };
}
