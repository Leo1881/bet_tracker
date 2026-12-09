import { verifiedMarketOutcome } from "./historicalSelectionOutcomeService";
import { canonicalHistoricalIdentity, compareDatedSelections } from "./dashboardService";
import { marketVenues } from "./topTeamsReportService";
import { prepareScoringReport } from "./scoringReportService";
import { performanceDateRange } from "./performanceReportService";

export const lossDefaults = Object.freeze({
  view: "markets", marketType: "exact", geography: "competition", scoreView: "mechanisms",
  country: "", league: "", venue: "overall", days: "", from: "", to: "", search: "",
  minimum: 10, pageSize: 25,
});
export const lossDefaultSort = Object.freeze({key: "rate", direction: "desc"});
export const lossViews = {
  markets: "Markets", teams: "Teams", geography: "Countries and competitions", odds: "Odds",
  scores: "Scorelines and loss mechanisms", reasons: "Recorded reasons", months: "Chronological trends",
};

const clean = value => String(value ?? "").trim().replace(/\s+/g, " ");
const normalize = value => clean(value).toLowerCase();
const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const keyOf = (...parts) => JSON.stringify(parts);
const settled = row => row.outcome === "win" || row.outcome === "loss";
const percent = (value, total) => total ? 100 * value / total : null;
const exactKey = market => keyOf("exact", market);
const familyKey = market => keyOf("family", market);
const supportedTotals = /^(Over|Under) (\d+(?:\.\d+)?)$/;
const unclassified = "Ambiguous or unsupported market";

function decimalOdds(input) {
  const raw = clean(input).replace(",", ".");
  if (!/^\d+(?:\.\d+)?$/.test(raw)) return null;
  const value = Number(raw);
  return Number.isFinite(value) && value > 1 ? value : null;
}

function addOdds(values, raw) {
  if (!clean(raw)) return;
  const value = decimalOdds(raw);
  if (value === null) values.invalid = true;
  else values.prices.add(value);
}

const oddsValues = () => ({prices: new Set(), invalid: false});

function collectAnnotations(rows) {
  const byKey = new Map();
  rows.forEach((row, index) => {
    const identity = canonicalHistoricalIdentity(row, index);
    if (!byKey.has(identity.key)) byKey.set(identity.key, {
      identity, sourceRows: 0, reasons: new Map(), explicit: oddsValues(), home: oddsValues(), away: oddsValues(),
    });
    const metadata = byKey.get(identity.key);
    metadata.sourceRows++;
    const reason = clean(row.REASON ?? row.reason);
    if (reason) {
      const normalized = normalize(reason);
      if (!metadata.reasons.has(normalized) || compare(reason, metadata.reasons.get(normalized)) < 0) metadata.reasons.set(normalized, reason);
    }
    addOdds(metadata.explicit, row.SELECTION_ODDS ?? row.selection_odds);
    addOdds(metadata.explicit, row.BET_SELECTION_ODDS ?? row.bet_selection_odds);
    addOdds(metadata.home, row.ODDS1 ?? row.odds1 ?? row.odds_1);
    addOdds(metadata.away, row.ODDS2 ?? row.odds2 ?? row.odds_2);
  });
  return byKey;
}

function oddsFor(selection, metadata, supported, strictSidePrice) {
  const explicit = metadata?.explicit ?? oddsValues();
  const references = {
    home: [...(metadata?.home.prices ?? [])].sort((a, b) => a - b),
    away: [...(metadata?.away.prices ?? [])].sort((a, b) => a - b),
  };
  const straight = selection.family === "Straight Win" && ["Home", "Away"].includes(selection.selection) && supported;
  const fallback = straight ? metadata?.[selection.selection === "Home" ? "home" : "away"] : null;
  const useExplicit = !(strictSidePrice && straight) && (explicit.prices.size > 0 || explicit.invalid);
  const evidence = useExplicit ? explicit : fallback ?? explicit;
  const invalid = explicit.invalid || Boolean(fallback?.invalid);
  const ambiguous = evidence.prices.size > 1 || (!supported && (explicit.prices.size > 0 ||
    references.home.length > 0 || references.away.length > 0));
  const price = supported && !ambiguous && (!strictSidePrice || !evidence.invalid) && evidence.prices.size === 1 ? [...evidence.prices][0] : null;
  return {
    price, references, invalid, ambiguous,
    source: price === null ? null : useExplicit ? "Recorded selection odds" : "Straight-win side odds",
  };
}

export function classifyHistoricalLoss(selection, score) {
  if (!score || selection.outcome !== "loss") return null;
  const [home, away] = score;
  const market = selection.marketLabel;
  const scoreOutcome = verifiedMarketOutcome({...selection, score});
  if (selection.family === "Straight Win" && ["Home", "Away"].includes(selection.selection)) {
    const margin = selection.selection === "Home" ? home - away : away - home;
    if (margin === 0) return {label: `${market} · Draw`, inconsistent: false};
    if (margin < 0) return {label: `${market} · ${margin === -1 ? "One-goal defeat" : "Defeat by two or more goals"}`, inconsistent: false};
    return {label: `${market} · Score indicates a win`, inconsistent: true};
  }
  if (selection.family === "Double Chance" && ["1X", "X2", "12"].includes(selection.selection)) {
    const label = {"1X": "Away victory", X2: "Home victory", 12: "Draw"}[selection.selection];
    const lost = scoreOutcome === "loss";
    return {label: `${market} · ${lost ? label : "Score indicates a win"}`, inconsistent: !lost};
  }
  const total = selection.family === "Over/Under" && selection.selection.match(supportedTotals);
  if (!total) return null;
  const [, direction, lineText] = total;
  const line = Number(lineText);
  const actual = home + away;
  const difference = actual - line;
  const lost = scoreOutcome === "loss";
  const label = lost ? (direction === "Over" ? "Below the line" : "Above the line")
    : difference === 0 ? "Score indicates a push" : "Score indicates a win";
  return {label: `${market} · ${label}`, inconsistent: !lost, actual, line, difference};
}

export function prepareSelectionReport(history, bets, {strictSidePrice = false, recognizeDraw = false} = {}) {
  const annotations = collectAnnotations(bets);
  const fixtures = new Map(prepareScoringReport(bets).classified.map(item => [item.key, item]));
  const countries = new Map();
  const competitions = new Map();
  const families = new Map();
  const markets = new Map();
  let referenceDate = null;
  const records = history.selections.map(selection => {
    const meta = annotations.get(selection.key);
    const identity = meta?.identity;
    const {country, countryLabel, league, leagueLabel, fixtureKey, marketKey, date} = selection;
    const home = identity?.homeLabel ?? selection.teamLabels[0] ?? "";
    const away = identity?.awayLabel ?? selection.teamLabels[1] ?? "";
    const participantVenues = marketVenues(selection);
    const supported = Boolean(marketKey && (participantVenues.length || (recognizeDraw && selection.family === "Straight Win" && selection.selection === "Draw")));
    const verified = Boolean(fixtureKey && normalize(home) !== normalize(away));
    const participants = !verified ? [] : participantVenues.map(venue => {
      const name = venue === "home" ? home : away;
      return {venue, name, key: keyOf(country, league, normalize(name))};
    });
    const match = fixtures.get(fixtureKey);
    const score = match?.status === "scored" ? match.scores[0] : null;
    const marketFamily = supported ? selection.family : unclassified;
    const competition = keyOf(country, league);
    if (country) countries.set(country, countryLabel);
    if (country && league) competitions.set(competition, {key: competition, country, label: `${leagueLabel} · ${countryLabel}`});
    families.set(familyKey(marketFamily), marketFamily);
    if (supported) markets.set(exactKey(marketKey), selection.marketLabel);
    if (verified && settled(selection) && (!referenceDate || date > referenceDate)) referenceDate = date;
    const reasons = [...(meta?.reasons ?? [])].sort(([a], [b]) => compare(a, b));
    return {
      ...selection, sourceRows: meta?.sourceRows ?? 1, competition, verified, participants, supported, marketFamily, home, away, reasons, score,
      scoreStatus: match?.status ?? "unverified", odds: oddsFor(selection, meta, supported, strictSidePrice),
      mechanism: classifyHistoricalLoss(selection, score),
    };
  });
  const options = map => [...map].sort((a, b) => compare(a[1], b[1]) || compare(a[0], b[0]));
  return {
    records, referenceDate, countries: options(countries),
    competitions: [...competitions.values()].sort((a, b) => compare(a.label, b.label) || compare(a.key, b.key)),
    marketOptions: [["Market families", options(families)], ["Exact markets", options(markets)]],
    diagnostics: {...lossDiagnostics(records), raw: bets.length, duplicates: history.duplicatesRemoved},
  };
}

export function prepareLossReport(history, bets) {
  return prepareSelectionReport(history, bets);
}

export function lossDiagnostics(records) {
  const counts = {canonical: records.length, conflicts: 0, pending: 0, void: 0, push: 0, unknown: 0, unresolvedDates: 0,
    unverifiedFixtures: 0, unattributed: 0, missingOdds: 0, invalidOdds: 0, ambiguousOdds: 0,
    missingScores: 0, incompleteScores: 0, invalidScores: 0, conflictingScores: 0, inconsistentLosses: 0,
    missingReasons: 0, multipleReasons: 0};
  for (const row of records) {
    if (row.outcome === "conflict") counts.conflicts++;
    if (["pending", "void", "push", "unknown"].includes(row.outcome)) counts[row.outcome]++;
    if (!row.date) counts.unresolvedDates++;
    if (!row.verified) counts.unverifiedFixtures++;
    if (!row.participants.length) counts.unattributed++;
    if (row.odds.invalid) counts.invalidOdds++;
    if (row.odds.ambiguous) counts.ambiguousOdds++;
    if (settled(row) && row.odds.price === null && !row.odds.ambiguous && !row.odds.invalid) counts.missingOdds++;
    if (row.scoreStatus === "missing") counts.missingScores++;
    if (row.scoreStatus === "incomplete") counts.incompleteScores++;
    if (row.scoreStatus === "invalid") counts.invalidScores++;
    if (row.scoreStatus === "conflict") counts.conflictingScores++;
    if (row.mechanism?.inconsistent) counts.inconsistentLosses++;
    if (row.outcome === "loss") {
      if (!row.reasons.length) counts.missingReasons++;
      if (row.reasons.length > 1) counts.multipleReasons++;
    }
  }
  return counts;
}

export function scopeLossReport(report, filters) {
  const range = performanceDateRange(filters, report.referenceDate);
  const query = normalize(filters.search);
  if (range.error) return {records: [], error: range.error, diagnostics: null};
  const records = report.records.flatMap(row => {
    if (filters.country && row.country !== filters.country) return [];
    if (filters.league && row.competition !== filters.league) return [];
    if (range.from && (!row.date || row.date < range.from || row.date > range.to)) return [];
    if (filters.market && filters.market !== familyKey(row.marketFamily) && filters.market !== exactKey(row.marketKey)) return [];
    const participants = row.participants.filter(item => (filters.venue === "overall" || filters.venue === item.venue) &&
      (!query || normalize(item.name).includes(query)));
    if ((query || filters.venue !== "overall") && !participants.length) return [];
    return [{...row, scopedParticipants: participants}];
  });
  return {records, diagnostics: lossDiagnostics(records)};
}

export function wilsonLossInterval(losses, sample) {
  if (!sample) return null;
  const z = 1.96;
  const proportion = losses / sample;
  const adjustment = z * z / sample;
  const centre = proportion + adjustment / 2;
  const margin = z * Math.sqrt((proportion * (1 - proportion) + adjustment / 4) / sample);
  return [
    100 * Math.max(0, (centre - margin) / (1 + adjustment)),
    100 * Math.min(1, (centre + margin) / (1 + adjustment)),
  ];
}

export function lossStats(records) {
  let wins = 0;
  let losses = 0;
  let priced = 0;
  let verifiedScores = 0;
  const losingFixtures = new Set();
  const fixtures = new Set();
  for (const row of records) {
    if (row.verified) fixtures.add(row.fixtureKey);
    if (row.outcome === "win") wins++;
    if (row.outcome === "loss") {
      losses++;
      if (row.score) verifiedScores++;
      if (row.verified) losingFixtures.add(row.fixtureKey);
    }
    if (settled(row) && row.odds.price !== null) priced++;
  }
  const sample = wins + losses;
  return {wins, losses, sample, fixtures: fixtures.size, losingFixtures: losingFixtures.size, priced, verifiedScores,
    rate: percent(losses, sample), interval: wilsonLossInterval(losses, sample)};
}

export function oddsBucket(price) {
  if (price < 1.4) return "Below 1.40";
  if (price < 1.7) return "1.40 to below 1.70";
  if (price < 2) return "1.70 to below 2.00";
  if (price < 2.5) return "2.00 to below 2.50";
  if (price < 3.5) return "2.50 to below 3.50";
  if (price < 5) return "3.50 to below 5.00";
  return "5.00 and above";
}

export function groupLossReport(records, filters, summary = lossStats(records)) {
  const groups = new Map();
  const opportunities = new Map();
  const lossOnly = filters.view === "reasons" || (filters.view === "scores" && filters.scoreView === "mechanisms");
  for (const row of records) {
    if (!settled(row) && (filters.view === "odds" || lossOnly)) continue;
    let entries = [];
    switch (filters.view) {
      case "teams":
        entries = row.scopedParticipants.map(participant => ({
          key: participant.key, label: participant.name, competition: `${row.countryLabel} · ${row.leagueLabel}`, participant,
        }));
        break;
      case "geography":
        if (row.country && (filters.geography === "country" || row.league)) {
          entries = [{key: filters.geography === "country" ? row.country : row.competition,
            label: filters.geography === "country" ? row.countryLabel : row.leagueLabel, competition: row.countryLabel}];
        }
        break;
      case "odds":
        if (row.supported) {
          const coverage = opportunities.get(row.marketKey) ?? {key: row.marketKey, label: row.marketLabel, sample: 0, covered: 0};
          coverage.sample++;
          if (row.odds.price !== null) coverage.covered++;
          opportunities.set(row.marketKey, coverage);
        }
        if (row.odds.price !== null) entries = [{
          key: keyOf(row.marketKey, row.odds.source, oddsBucket(row.odds.price)),
          label: row.marketLabel, competition: `${row.odds.source} · ${oddsBucket(row.odds.price)}`, marketKey: row.marketKey,
        }];
        break;
      case "scores":
        if (filters.scoreView === "scorelines" && row.score) entries = [{key: keyOf(...row.score), label: row.score.join("–")}];
        if (filters.scoreView === "mechanisms" && row.outcome === "loss") {
          const label = row.mechanism?.label ?? "Mechanism unavailable";
          entries = [{key: label, label}];
        }
        break;
      case "reasons":
        if (row.outcome === "loss") {
          const label = row.reasons.length > 1 ? `Multiple annotations · ${row.reasons.map(([, label]) => label).join(" / ")}`
            : row.reasons[0]?.[1] ?? "No recorded reason";
          entries = [{key: keyOf(...row.reasons.map(([key]) => key)), label}];
        }
        break;
      case "months":
        if (row.date) entries = [{key: row.date.slice(0, 7), label: row.date.slice(0, 7)}];
        break;
      default: {
        const family = filters.marketType === "family";
        entries = [{key: family ? familyKey(row.marketFamily) : row.supported ? exactKey(row.marketKey) : unclassified,
          label: family ? row.marketFamily : row.supported ? row.marketLabel : unclassified}];
      }
    }
    for (const {participant, ...entry} of entries) {
      if (!groups.has(entry.key)) groups.set(entry.key, {...entry, records: []});
      groups.get(entry.key).records.push(participant ? {...row, scopedParticipants: [participant]} : row);
    }
  }
  const rows = [...groups.values()].map(group => {
    const stats = lossStats(group.records);
    return {...group, ...stats,
      lossShare: percent(stats.losses, summary.losses),
      displayRate: lossOnly ? null : stats.rate,
    };
  });
  return {
    rows: lossOnly ? rows : rows.filter(group => group.sample >= filters.minimum),
    matching: rows.length, lossOnly,
    coverage: [...opportunities.values()].sort((a, b) => compare(a.label, b.label) || compare(a.key, b.key)),
  };
}

export function pageLossGroups(rows, sort, requested, size) {
  const direction = sort.direction === "asc" ? 1 : -1;
  const sorted = [...rows].sort((a, b) => {
    const left = a[sort.key] ?? (sort.key === "competition" ? "" : null);
    const right = b[sort.key] ?? (sort.key === "competition" ? "" : null);
    if (left === null && right !== null) return 1;
    if (right === null && left !== null) return -1;
    return direction * compare(left, right) || compare(a.key, b.key);
  });
  const pages = Math.max(1, Math.ceil(sorted.length / size));
  const page = Math.min(requested, pages);
  return {rows: sorted.slice((page - 1) * size, page * size), page, pages};
}

export function recentLossSelections(records) {
  const ordered = records.filter(row => row.date && row.verified && settled(row)).sort(compareDatedSelections);
  const tiedDays = new Set(ordered.filter((row, index) => row.date === ordered[index - 1]?.date).map(row => row.date)).size;
  return {tiedDays, periods: [5, 10, 20].map(limit => ({limit, ...lossStats(ordered.slice(-limit))}))};
}
