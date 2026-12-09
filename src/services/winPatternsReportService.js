import {verifiedMarketOutcome} from "./historicalSelectionOutcomeService";
import {compareDatedSelections} from "./dashboardService";
import {groupLossReport, lossDefaults, lossStats, oddsBucket, prepareSelectionReport, scopeLossReport, wilsonLossInterval} from "./lossPatternsReportService";

export const winDefaults = {...lossDefaults, market: ""};
export const winViews = {
  markets: "Markets", recipes: "Winning recipes", teams: "Teams", geography: "Countries and competitions",
  odds: "Odds", scores: "Verified scorelines", months: "Chronological trends",
};
const settled = row => row.outcome === "win" || row.outcome === "loss";
const percent = (count, total) => total ? 100 * count / total : null;

function scoreDiagnostics(records) {
  const wins = records.filter(row => row.outcome === "win");
  return {
    confirmedWins: wins.filter(row => row.scoreOutcome === "win").length,
    contradictedWins: wins.filter(row => row.scoreOutcome === "loss").length,
    winsWithPushScore: wins.filter(row => row.scoreOutcome === "push").length,
    winsWithoutVerification: wins.filter(row => row.scoreOutcome === null).length,
  };
}

export function prepareWinReport(history, bets) {
  const report = prepareSelectionReport(history, bets, {strictSidePrice: true, recognizeDraw: true});
  const records = report.records.map(row => ({...row, scoreOutcome: verifiedMarketOutcome(row)}));
  return {...report, records, diagnostics: {...report.diagnostics, ...scoreDiagnostics(records)}};
}

export function scopeWinReport(report, filters) {
  const scope = scopeLossReport(report, filters);
  if (scope.error) return scope;
  const raw = scope.records.reduce((count, row) => count + row.sourceRows, 0);
  return {...scope, diagnostics: {...scope.diagnostics, raw, duplicates: raw - scope.records.length,
    ...scoreDiagnostics(scope.records)}};
}

export function winStats(records) {
  const {wins, losses, sample, priced} = lossStats(records);
  const fixtures = new Set();
  const winningFixtures = new Set();
  for (const row of records) {
    if (!settled(row) || !row.verified) continue;
    fixtures.add(row.fixtureKey);
    if (row.outcome === "win") winningFixtures.add(row.fixtureKey);
  }
  return {wins, losses, sample, priced, fixtures: fixtures.size, winningFixtures: winningFixtures.size,
    rate: percent(wins, sample), interval: wilsonLossInterval(wins, sample)};
}

export function recipeVenue(row) {
  if (row.participants.length === 2 || (row.family === "Straight Win" && row.selection === "Draw")) return "Both participants";
  return {home: "Home", away: "Away"}[row.participants[0]?.venue] ?? "Unattributed";
}

function recipeGroups(records) {
  const groups = new Map();
  for (const row of records) {
    if (!settled(row) || row.odds.price === null) continue;
    const venue = recipeVenue(row);
    const competition = `${venue} · ${row.odds.source} · ${oddsBucket(row.odds.price)}`;
    const key = JSON.stringify([row.marketKey, competition]);
    if (!groups.has(key)) groups.set(key, {key, label: row.marketLabel, competition, records: []});
    groups.get(key).records.push(row);
  }
  return [...groups.values()];
}

export function groupWinReport(records, filters, summary = winStats(records)) {
  const markets = new Map();
  for (const row of records) {
    if (!settled(row) || !row.supported) continue;
    if (!markets.has(row.marketKey)) markets.set(row.marketKey, {key: row.marketKey, label: row.marketLabel, sample: 0, wins: 0, covered: 0});
    const market = markets.get(row.marketKey);
    market.sample++;
    market.wins += Number(row.outcome === "win");
    market.covered += Number(row.odds.price !== null);
  }
  const scorelines = filters.view === "scores";
  const population = scorelines ? records.filter(row => row.score && settled(row)) : records;
  const groups = filters.view === "recipes" ? recipeGroups(records) :
    groupLossReport(population, {...filters, scoreView: "scorelines", minimum: 0}).rows;
  const rows = groups.map(group => {
    const stats = winStats(group.records);
    const confirmed = scorelines ? winStats(group.records.filter(row => row.outcome === "win" && row.scoreOutcome === "win")) : stats;
    const keys = new Set(group.records.filter(settled).map(row => row.marketKey));
    const market = keys.size === 1 ? markets.get([...keys][0]) : null;
    const rate = scorelines ? null : stats.rate;
    return {...group, ...stats, confirmedWins: confirmed.wins, winningFixtures: confirmed.winningFixtures, rate, interval: scorelines ? null : stats.interval,
      winShare: percent(confirmed.wins, summary.wins),
      overallLift: rate === null ? null : rate - summary.rate,
      marketLift: rate === null || !market ? null : rate - percent(market.wins, market.sample)};
  });
  return {
    rows: rows.filter(row => row.sample >= filters.minimum),
    matching: rows.length,
    coverage: [...markets.values()].sort((a,b) => a.label.localeCompare(b.label)),
  };
}

export function recentWinSelections(records) {
  const ordered = records.filter(row => row.date && row.verified && settled(row)).sort(compareDatedSelections);
  const tiedDays = new Set(ordered.filter((row, index) => row.date === ordered[index - 1]?.date).map(row => row.date)).size;
  return {tiedDays, periods: [5, 10, 20].map(limit => ({limit, ...winStats(ordered.slice(-limit))}))};
}
