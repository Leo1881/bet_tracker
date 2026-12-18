import {summarizeCandidates, validationScoreBand, scoreBands} from "./recommendationValidationService";

const market = row => row.marketKey === "SW" ? `SW ${row.side}` : row.marketKey;
const by = (rows, key) => {
  const groups = new Map();
  for (const row of rows) {
    const label = key(row);
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(row);
  }
  return groups;
};
const summaries = (rows, key) =>
  Object.fromEntries([...by(rows, key)].map(([label, group]) => [label, summarizeCandidates(group)]));

// AUC is a rank statistic. Ties count as half a concordant pair.
export function scoreAuc(rows, score) {
  const ordered = rows.filter(row => typeof row.correct === "boolean" && Number.isFinite(score(row)))
    .sort((a, b) => score(a) - score(b));
  let negatives = 0;
  let positives = 0;
  let concordant = 0;
  for (let start = 0; start < ordered.length;) {
    let end = start + 1;
    while (end < ordered.length && score(ordered[end]) === score(ordered[start])) end++;
    const hits = ordered.slice(start, end).filter(row => row.correct).length;
    const misses = end - start - hits;
    concordant += hits * (negatives + misses / 2);
    positives += hits;
    negatives += misses;
    start = end;
  }
  return positives && negatives ? concordant / (positives * negatives) : null;
}

const percentileInterval = values => {
  const valid = values.filter(Number.isFinite).sort((a, b) => a - b);
  return valid.length ? [valid[Math.floor((valid.length - 1) * 0.025)], valid[Math.ceil((valid.length - 1) * 0.975)]] : null;
};

// Deterministic resampling for reviewable results. All candidate rows in a block move together.
function bootstrap(rows, block, statistics, iterations) {
  const groups = [...by(rows, block).values()];
  if (groups.length < 10 || iterations <= 0) return {
    blocks: groups.length, iterations: 0, intervals: statistics.map(() => null),
  };
  let state = 20260901;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const values = statistics.map(() => []);
  for (let i = 0; i < iterations; i++) {
    const sample = groups.flatMap(() => groups[Math.floor(random() * groups.length)]);
    statistics.forEach((statistic, index) => values[index].push(statistic(sample)));
  }
  return {blocks: groups.length, iterations, intervals: values.map(percentileInterval)};
}

const competition = row => {
  const [, country, league, , , category] = JSON.parse(row.fixtureKey);
  return JSON.stringify([country, league, category]);
};

function pairCounts(pairs) {
  const result = {pairs: pairs.length, bothCorrect: 0, primaryOnly: 0, alternativeOnly: 0, bothIncorrect: 0};
  for (const {primary, alternative} of pairs) {
    const outcome = primary.correct ? (alternative.correct ? "bothCorrect" : "primaryOnly") :
      (alternative.correct ? "alternativeOnly" : "bothIncorrect");
    result[outcome]++;
  }
  return result;
}

const difference = rows => rows.length ? rows.reduce((sum, row) =>
  sum + Number(row.primary.correct) - Number(row.alternative.correct), 0) / rows.length : null;

const gapBand = gap => gap < 1 ? "<1" : gap < 3 ? "1–<3" : gap < 5 ? "3–<5" : gap < 10 ? "5–<10" : "10+";

function rankings(rows, iterations) {
  const competitionForPair = pair => competition(pair.primary);
  const runnerUp = [];
  const alternatives = [];
  const ticketReadyFirst = [];
  let noReadyAmongSelected = 0;
  for (const [fixtureKey, fixture] of by(rows, row => row.fixtureKey)) {
    const primary = fixture.find(row => row.chosen);
    if (typeof primary?.correct !== "boolean") continue;
    // F07 retains the accepted engine's ranking order, including its tie order.
    const eligible = fixture.filter(row => row.stakeEligible && !row.chosen);
    const pairs = eligible.filter(row => typeof row.correct === "boolean")
      .map(alternative => ({fixtureKey, primary, alternative}));
    alternatives.push(...pairs);
    const second = eligible[0];
    if (typeof second?.correct === "boolean") runnerUp.push({fixtureKey, primary, alternative: second});
    const ready = fixture.find(row => row.ticketReady);
    if (!ready) noReadyAmongSelected++;
    if (typeof ready?.correct === "boolean") ticketReadyFirst.push({fixtureKey, primary, alternative: ready});
  }
  return {
    allAlternatives: pairCounts(alternatives),
    fixturesWithWinningAlternativeWhenPrimaryWrong: new Set(alternatives.filter(pair =>
      !pair.primary.correct && pair.alternative.correct).map(pair => pair.fixtureKey)).size,
    fixturesWithLosingAlternativeWhenPrimaryRight: new Set(alternatives.filter(pair =>
      pair.primary.correct && !pair.alternative.correct).map(pair => pair.fixtureKey)).size,
    runnerUp: {
      ...pairCounts(runnerUp), difference: difference(runnerUp),
      fixtureBootstrap: bootstrap(runnerUp, pair => pair.fixtureKey, [difference], iterations),
      competitionBootstrap: bootstrap(runnerUp, competitionForPair, [difference], iterations),
      byGap: Object.fromEntries([...by(runnerUp, pair => gapBand(pair.primary.score - pair.alternative.score))]
        .map(([key, group]) => [key, {...pairCounts(group), difference: difference(group)}])),
      byMarkets: Object.fromEntries([...by(runnerUp, pair => `${market(pair.primary)} | ${market(pair.alternative)}`)]
        .map(([key, group]) => [key, pairCounts(group)])),
    },
    exploratoryTicketReadyFirst: {
      ...pairCounts(ticketReadyFirst), difference: difference(ticketReadyFirst), suppressed: noReadyAmongSelected,
    },
  };
}

function scoreResearch(rows, iterations) {
  return Object.fromEntries([...by(rows, market)].map(([key, candidates]) => {
    const bands = summaries(candidates, row => validationScoreBand(row.score));
    const adjacent = scoreBands.slice(1).map((label, i) => {
      const lower = bands[scoreBands[i]];
      const upper = bands[label];
      return {lower: scoreBands[i], upper: label, lowerN: lower?.settled ?? 0, upperN: upper?.settled ?? 0,
        difference: lower?.settled && upper?.settled ? upper.accuracy - lower.accuracy : null};
    });
    const auc = group => scoreAuc(group, row => row.score);
    return [key, {bands, adjacent, auc: auc(candidates),
      competitionBootstrap: bootstrap(candidates, competition, [auc], iterations)}];
  }));
}

function drawResearch(rows, iterations) {
  const candidates = rows.filter(row => row.marketKey === "12" && row.drawAdjustment);
  const before = rows => scoreAuc(rows, row => row.drawAdjustment.beforePenalty);
  const after = rows => scoreAuc(rows, row => row.drawAdjustment.afterDrawPenalty);
  const final = rows => scoreAuc(rows, row => row.drawAdjustment.afterPenalty);
  const withoutPenalty = rows => scoreAuc(rows, row =>
    row.drawAdjustment.beforePenalty * row.drawAdjustment.fallbackMultiplier);
  const contrast = (left, right) => rows => {
    const a = left(rows);
    const b = right(rows);
    return a === null || b === null ? null : a - b;
  };
  const stats = [before, after, final, withoutPenalty, contrast(after, before), contrast(final, withoutPenalty)];
  const labels = ["initial", "postPenalty", "final", "noPenaltyWithCompetition", "penaltyDelta", "isolatedFinalDelta"];
  return {
    labels, values: stats.map(statistic => statistic(candidates)),
    fixtureBootstrap: bootstrap(candidates, row => row.fixtureKey, stats, iterations),
    competitionBootstrap: bootstrap(candidates, competition, stats, iterations),
    bySource: Object.fromEntries([...by(candidates, row => row.evidenceSource)].map(([key, group]) =>
      [key, {draws: group.filter(row => row.correct === false).length, ...summarizeCandidates(group), values: stats.map(fn => fn(group))}])),
    bySample: Object.fromEntries([...by(candidates, row => row.sample < 7 ? "<7" : row.sample < 20 ? "7–19" : "20+")]
      .map(([key, group]) => [key, {...summarizeCandidates(group), values: stats.map(fn => fn(group))}])),
    byPenalty: summaries(candidates, row => row.drawAdjustment.penalty === 0 ? "Zero" :
      row.drawAdjustment.penalty < 0.05 ? ">0–<5%" : row.drawAdjustment.penalty < 0.1 ? "5–<10%" : "10–15%"),
  };
}

function coverage(row) {
  const c = row.coverage;
  if (!c) return "Unknown";
  if (!(c.home && c.away)) return c.home || c.away ? "One-sided" : "Neither";
  const gap = Math.abs(c.homeOnly - c.awayOnly) / c.unique;
  return gap === 0 ? "Equal exclusive shares" : gap >= 0.5 ? "Exclusive-share gap ≥50 pp" : "Other two-sided";
}

export function analyzeHoldout(replay, {iterations = 1000} = {}) {
  if (!Array.isArray(replay?.candidateEvents)) throw new Error("Candidate-level replay required");
  const rows = replay.candidateEvents.filter(row => row.holdout);
  if (!rows.length) throw new Error("No holdout candidates in replay");
  const eligibility = row => row.stakeEligible ? "Eligible" : "Rejected";
  const riskKey = getter => row => [market(row), eligibility(row), getter(row)].join(" | ");
  const evidenceDimensions = [
    ["coverage", coverage],
    ["source", row => row.evidenceSource ?? "Unavailable"],
    ["sample", row => row.sample < 7 ? "<7" : row.sample < 20 ? "7–19" : "20+"],
    ["components", row => row.drawAdjustment ? "Draw model" :
      Object.values(row.components ?? {}).map(value => Number.isFinite(value) ? "Present" : "Missing").join("/") || "Absent"],
    ["opponent", row => row.opponent?.effectiveWeight > 0 ? row.opponent.source :
      row.opponent?.total ? "Available, unused" : "None"],
  ];
  return {
    scope: "Exploratory analysis of the existing results-only holdout",
    fixtures: new Set(rows.map(row => row.fixtureKey)).size, candidates: rows.length,
    competitions: by(rows, competition).size,
    bandComposition: summaries(rows, row => [validationScoreBand(row.score), market(row)].join(" | ")),
    byMarket: scoreResearch(rows, iterations),
    rankings: rankings(rows, iterations),
    evidenceRisk: summaries(rows, riskKey(row => row.evidenceRisk)),
    overallRisk: summaries(rows, riskKey(row => row.risk)),
    evidenceDimensions: Object.fromEntries(evidenceDimensions.map(([name, key]) =>
      [name, summaries(rows, riskKey(key))])),
    straightWin: {
      rejection: summaries(rows.filter(row => row.marketKey === "SW").flatMap(row =>
        row.rejectionIds.map(reason => ({...row, reason}))), row => row.reason),
      history: summaries(rows.filter(row => row.marketKey === "SW"), row => `${row.side} | ${row.sample < 3 ? "<3" : "≥3"}`),
    },
    dc12: drawResearch(rows, iterations),
  };
}
