import {fixtureKey, parseFinalScore} from "./historicalMatchService";
import {normalizeFixtureDate} from "../utils/fixtureDate";

export const scoreBands = ["<50", "50–59.99", "60–69.99", "70–74.99", "75–79.99",
  "80–84.99", "85–89.99", "90–94.99", "95–100"];
export const markets = ["SW home", "SW away", "1X", "X2", "12",
  ...[1.5, 2.5, 3.5, 4.5].flatMap(line => ["over " + line, "under " + line])];

export function validationScoreBand(score) {
  if (!Number.isFinite(score) || score < 0 || score > 100) return "Unknown";
  const index = [50, 60, 70, 75, 80, 85, 90, 95].findIndex(limit => score < limit);
  return scoreBands[index < 0 ? 8 : index];
}

function group(rows, key) {
  const groups = Object.create(null);
  for (const row of rows) {
    const label = key(row);
    (groups[label] ??= []).push(row);
  }
  return groups;
}

function metricGroups(rows, key, labels = []) {
  const groups = group(rows, key);
  return Object.fromEntries([...new Set([...labels, ...Object.keys(groups)])]
    .map(label => [label, summarizeCandidates(groups[label] ?? [])]));
}

function clusterInterval(values, mean, observations, lower, upper) {
  const n = values.length;
  if (n < 10 || mean === lower || mean === upper) return null;
  const residual = values.reduce((sum, value) => sum + value ** 2, 0);
  if (residual === 0) return null;
  const margin = 1.96 * Math.sqrt((n / (n - 1)) * residual) / observations;
  return [Math.max(lower, mean - margin), Math.min(upper, mean + margin)];
}

export function summarizeCandidates(rows) {
  const settled = rows.filter(row => typeof row.correct === "boolean");
  const byFixture = Object.values(group(settled, row => row.fixtureKey));
  const correct = settled.filter(row => row.correct).length;
  const n = settled.length;
  const accuracy = n ? correct / n : null;
  const correlated = n > byFixture.length;
  let wilson95 = null;
  let clustered95 = null;
  if (n && !correlated) {
    const z = 1.96;
    const denominator = 1 + z * z / n;
    const center = (accuracy + z * z / (2 * n)) / denominator;
    const radius = z * Math.sqrt(accuracy * (1 - accuracy) / n + z * z / (4 * n * n)) / denominator;
    wilson95 = [Math.max(0, center - radius), Math.min(1, center + radius)];
  } else if (n) {
    clustered95 = clusterInterval(byFixture.map(fixture =>
      fixture.reduce((sum, row) => sum + Number(row.correct) - accuracy, 0)), accuracy, n, 0, 1);
  }
  return {
    assessed: rows.length, fixtures: new Set(rows.map(row => row.fixtureKey)).size,
    settled: n, settledFixtures: byFixture.length, correct, incorrect: n - correct, accuracy,
    marketEligible: rows.filter(row => row.marketEligible).length,
    finalEligible: rows.filter(row => row.stakeEligible).length,
    selected: rows.filter(row => row.chosen).length,
    ticketReady: rows.filter(row => row.ticketReady).length,
    wilsonLowerBound: wilson95?.[0] ?? null, wilson95, clustered95,
  };
}

export function pairedAlternatives(rows) {
  const bands = ["<1", "1–<3", "3–<5", "5–<10", "10+"];
  const pairs = Object.values(group(rows, row => row.fixtureKey)).flatMap(fixture => {
    const chosen = fixture.find(row => row.chosen);
    if (typeof chosen?.correct !== "boolean") return [];
    return fixture.filter(row => !row.chosen && row.stakeEligible && typeof row.correct === "boolean")
      .map(alternative => {
        const gap = chosen.score - alternative.score;
        const index = [1, 3, 5, 10].findIndex(limit => gap < limit);
        return {fixtureKey: chosen.fixtureKey, band: bands[index < 0 ? 4 : index],
          delta: Number(chosen.correct) - Number(alternative.correct)};
      });
  });
  const groups = group(pairs, pair => pair.band);
  return Object.fromEntries(bands.map(band => {
    const entries = groups[band] ?? [];
    const fixtures = Object.values(group(entries, pair => pair.fixtureKey));
    const differences = fixtures.map(pairs => pairs.reduce((sum, pair) => sum + pair.delta, 0) / pairs.length);
    const n = differences.length;
    const average = n ? differences.reduce((sum, value) => sum + value, 0) / n : null;
    return [band, {pairs: entries.length, fixtures: n, average,
      selectedOnlyCorrect: entries.filter(pair => pair.delta === 1).length,
      alternativeOnlyCorrect: entries.filter(pair => pair.delta === -1).length,
      clustered95: n ? clusterInterval(differences.map(value => value - average), average, n, -1, 1) : null}];
  }));
}

function auditRows(rows, diagnostics) {
  const fixtureRows = new Map();
  const values = value => String(value ?? "").trim();
  let invalidIdentity = 0, invalidDates = 0, missingScores = 0, invalidScores = 0;
  let unsettledStatus = 0, unknownStatus = 0;
  const fields = ["DATE", "BET_ID", "COUNTRY", "LEAGUE", "ODDS1", "ODDSX", "ODDS2",
    "HOME_TEAM_GAMES_PLAYED", "AWAY_TEAM_GAMES_PLAYED", "LAST_5_RESULT_HOME", "LAST_5_RESULT_AWAY"];
  const populated = Object.fromEntries(fields.map(field => [field, 0]));
  for (const row of rows) {
    fields.forEach(field => { if (values(row[field])) populated[field]++; });
    if (!normalizeFixtureDate(row.DATE, row.BET_ID)) invalidDates++;
    if (["COUNTRY", "LEAGUE", "HOME_TEAM", "AWAY_TEAM"].some(field => !values(row[field]))) invalidIdentity++;
    const status = values(row.RESULT).toLowerCase();
    if (["", "pending", "unsettled"].includes(status)) unsettledStatus++;
    else if (!["win", "loss", "void", "push"].includes(status)) unknownStatus++;
    const scores = [row.HOME_SCORE, row.AWAY_SCORE];
    if (scores.some(value => !values(value))) missingScores++;
    if (scores.some(value => values(value) && parseFinalScore(value) === null)) invalidScores++;
    const key = fixtureKey(row);
    if (!key) continue;
    if (!fixtureRows.has(key)) fixtureRows.set(key, {count: 0, bets: new Set(), markets: new Set()});
    const fixture = fixtureRows.get(key);
    fixture.count++;
    if (values(row.BET_ID)) fixture.bets.add(values(row.BET_ID));
    if (values(row.BET_TYPE)) fixture.markets.add(values(row.BET_TYPE));
  }
  const fixtures = [...fixtureRows.values()];
  return {
    sourceRows: rows.length, invalidIdentity, invalidDates, missingScores, invalidScores, unsettledStatus, unknownStatus,
    identifiedFixtures: fixtures.length, duplicateRows: fixtures.reduce((sum, fixture) => sum + fixture.count - 1, 0),
    duplicateFixtures: fixtures.filter(fixture => fixture.count > 1).length,
    acrossBetIds: fixtures.filter(fixture => fixture.bets.size > 1).length,
    acrossMarkets: fixtures.filter(fixture => fixture.markets.size > 1).length,
    conflictingFixtures: diagnostics.conflicts.length, incompleteFixtures: diagnostics.incompleteFixtures.length, populated,
  };
}

function coverageLabel(coverage) {
  if (!coverage) return "Unknown";
  if (coverage.home && coverage.away) return "Both";
  if (coverage.home) return "Home only";
  if (coverage.away) return "Away only";
  return "Neither";
}

// Tie-aware AUROC using sorted ranks for DC12's one outcome per fixture.
function discrimination(rows, score) {
  const ordered = rows.filter(row => typeof row.correct === "boolean" && Number.isFinite(score(row)))
    .sort((a, b) => score(a) - score(b));
  const positive = ordered.filter(row => row.correct).length;
  const negative = ordered.length - positive;
  if (!positive || !negative) return null;
  let rankSum = 0;
  for (let i = 0; i < ordered.length;) {
    let end = i + 1;
    while (end < ordered.length && score(ordered[i]) === score(ordered[end])) end++;
    const averageRank = (i + 1 + end) / 2;
    for (; i < end; i++) if (ordered[i].correct) rankSum += averageRank;
  }
  return (rankSum - positive * (positive + 1) / 2) / (positive * negative);
}

export function buildF07Report(input, replay, {holdoutStart, modelVersion}) {
  const rows = replay.candidateEvents.filter(row => row.holdout);
  const selected = replay.events.filter(row => row.holdout);
  const market = row => row.marketKey === "SW" ? "SW " + (row.side ?? "unknown") : row.marketKey ?? "Unknown";
  const status = row => row.chosen ? "Primary" : row.stakeEligible ? "Eligible alternative" : "Rejected";
  const evidence = row => coverageLabel(row.coverage);
  const composition = row => {
    const c = row.coverage;
    if (!c) return "Unknown";
    if (evidence(row) !== "Both") return evidence(row);
    const gap = Math.abs(c.homeOnly - c.awayOnly) / c.unique;
    return gap === 0 ? "Equal" : gap < 0.25 ? "Exclusive-share gap >0–<25 pp" :
      gap < 0.5 ? "Exclusive-share gap 25–<50 pp" : "Exclusive-share gap ≥50 pp";
  };
  const opponentCandidates = rows.filter(row => ["SW", "1X", "X2"].includes(row.marketKey));
  const opponentGroup = row => {
    const item = row.opponent;
    if (!item?.effectiveWeight) return item?.total ? "Available but unused" : "None";
    const source = /cross.competition/i.test(item.source) ? "Cross-competition" : "Same competition";
    return source + " | " + (item.effectiveWeight < 0.05 ? "<5%" : item.effectiveWeight < 0.1 ? "5–<10%" : "≥10%");
  };
  const reasons = rows.flatMap(row => row.rejectionIds.map(id => ({...row, rejectionId: id})));
  const dc12 = rows.filter(row => row.marketKey === "12" && row.drawAdjustment);
  const straight = rows.filter(row => row.marketKey === "SW");
  const chosenScore = new Map(rows.filter(row => row.chosen).map(row => [row.fixtureKey, row.score]));
  return {
    holdoutStart, modelVersion, mode: "Results only",
    integrity: auditRows(input, replay.diagnostics),
    evaluated: {fixtures: selected.length, firstDate: selected[0]?.date ?? null, lastDate: selected.at(-1)?.date ?? null,
      expectedCandidatesPerFixture: 13, fixturesWithOtherCandidateCount: Object.values(group(rows, row => row.fixtureKey))
        .filter(fixture => fixture.length !== 13).length},
    market: metricGroups(rows, market, markets),
    score: metricGroups(rows, row => validationScoreBand(row.score), scoreBands),
    marketByScore: metricGroups(rows, row => market(row) + " | " + validationScoreBand(row.score)),
    familyByScore: metricGroups(rows, row => row.market + " | " + validationScoreBand(row.score)),
    evidenceRisk: metricGroups(rows, row => row.evidenceRisk ?? "Unknown"),
    overallRisk: metricGroups(rows, row => row.risk ?? "Unknown"),
    teamCoverage: metricGroups(rows, evidence),
    teamCoverageByMarket: metricGroups(rows, row => market(row) + " | " + evidence(row)),
    imbalance: metricGroups(rows, row => row.market + " | " + composition(row)),
    coverageCounts: metricGroups(rows.filter(row => row.coverage), row => {
      const {homeOnly, awayOnly, shared, unique} = row.coverage;
      return [market(row), homeOnly, awayOnly, shared, unique].join(" | ");
    }),
    dc12Source: metricGroups(dc12, row => [row.evidenceSource, evidence(row), row.evidenceRisk].join(" | ")),
    scoreSupport: metricGroups(rows, row => row.market + " | " + (row.scoreEvidence ?? "Unavailable")),
    componentAvailability: metricGroups(rows, row => {
      if (row.marketKey === "12") return "Double Chance 12 | Separate draw model";
      const parts = Object.values(row.components ?? {});
      const found = parts.filter(Number.isFinite).length;
      return row.market + " | " + (row.scoreEvidence === "Context-only" ? "Context-only" :
        !found ? "Unavailable" : found === parts.length ? "Complete" : "Partial");
    }),
    independentOpponent: metricGroups(opponentCandidates, opponentGroup),
    independentOpponentByMarket: metricGroups(opponentCandidates, row => market(row) + " | " + opponentGroup(row)),
    opponentSharedExclusions: rows.filter(row => row.opponent?.shared > 0).length,
    dc12Discrimination: {
      fixtures: dc12.length,
      prePenaltyAuc: discrimination(dc12, row => row.drawAdjustment.beforePenalty),
      postDrawPenaltyAuc: discrimination(dc12, row => row.drawAdjustment.afterDrawPenalty),
      postCompetitionMultiplierAuc: discrimination(dc12, row => row.drawAdjustment.afterPenalty),
      penalized: dc12.filter(row => row.drawAdjustment.penalty > 0).length,
      cappedAt15Percent: dc12.filter(row => row.drawAdjustment.penalty === 0.15).length,
      dominant: metricGroups(dc12, row => row.drawAdjustment.dominant.join(" + ") || "None"),
      indicators: Object.fromEntries([...new Set(dc12.flatMap(row =>
        row.drawAdjustment.indicators.map(indicator => indicator.name)))].map(name => [name,
        metricGroups(dc12, row => {
          const indicator = row.drawAdjustment.indicators.find(item => item.name === name);
          return !Number.isFinite(indicator?.rate) ? "Unavailable" : (indicator.rate < 0.2 ? "<20%" : "≥20%") +
            (indicator.qualifies ? " | qualifying" : " | baseline or excluded");
        }),
      ])),
    },
    selectionStatus: metricGroups(rows, status),
    rejectionReasons: metricGroups(reasons, row => row.rejectionId),
    straightWin: {total: summarizeCandidates(straight), rejectionReasons: metricGroups(
      reasons.filter(row => row.marketKey === "SW"), row => row.rejectionId),
      withoutHistory: summarizeCandidates(straight.filter(row => row.sample === 0)),
      standingsFallback: summarizeCandidates(straight.filter(row => row.marketReason?.startsWith("Standings fallback"))),
      higherScoringAlternative: straight.filter(row => row.stakeEligible && row.score < chosenScore.get(row.fixtureKey)).length,
      tiedWithSelected: straight.filter(row => row.stakeEligible && !row.chosen && row.score === chosenScore.get(row.fixtureKey)).length},
    pairedScoreGap: pairedAlternatives(rows),
    individualTicketEligibility: {
      fixturesWithReadyCandidate: new Set(rows.filter(row => row.ticketReady).map(row => row.fixtureKey)).size,
      readyPrimary: summarizeCandidates(selected.filter(row => row.ticketReady)),
      excludedPrimary: summarizeCandidates(selected.filter(row => !row.ticketReady)),
      readyPrimaryByRisk: metricGroups(selected.filter(row => row.ticketReady), row => row.risk ?? "Unknown"),
      originalTicketBatchesReconstructed: false,
    },
  };
}
