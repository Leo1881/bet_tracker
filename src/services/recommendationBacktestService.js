import { buildHistoricalMatchHistory } from "./historicalMatchService";
import { evaluateFixtureRecommendations } from "./recommendationEngineService";
import { evaluateRecommendationOutcome } from "./recommendationOutcomeService";
import { isTicketReady, marketKey } from "./finalSelectionService";
import { normalizeFixtureDate } from "../utils/fixtureDate";

function summarize(events, candidateRows = false) {
  const scored = events.filter(event => typeof event.correct === "boolean");
  const fixtures = new Set(events.map(event => event.fixtureKey)).size;
  const scoredFixtures = new Set(scored.map(event => event.fixtureKey)).size;
  const hits = scored.filter(event => event.correct).length;
  const n = scored.length;
  const accuracy = n ? hits / n : null;
  const z = 1.96;
  let wilson95 = null;
  // Multiple candidates for a fixture are correlated. A row-level interval would overstate precision.
  if (n && n === scoredFixtures) {
    const denominator = 1 + z * z / n;
    const center = (accuracy + z * z / (2 * n)) / denominator;
    const margin = z * Math.sqrt(accuracy * (1 - accuracy) / n + z * z / (4 * n * n)) / denominator;
    wilson95 = [Math.max(0, center - margin), Math.min(1, center + margin)];
  }
  return {
    fixtures, scoredFixtures, selected: n, coverage: fixtures ? scoredFixtures / fixtures : null,
    accuracy, hits, sampleSize: n, wilson95,
    ...(candidateRows ? {candidateRows: events.length, correlated: n > scoredFixtures} : {}),
  };
}

function scoreBand(score, width) {
  if (!Number.isFinite(score) || score < 0 || score > 100) return "Unknown";
  return String(Math.floor(Math.min(99.999, score) / width) * width);
}

function group(events, key, candidateRows = false) {
  const groups = new Map();
  for (const event of events) {
    const label = key(event);
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(event);
  }
  return Object.fromEntries([...groups].map(([label, rows]) => [label, summarize(rows, candidateRows)]));
}

export function replayRecommendationEngine(rows, options) {
  return replayRecommendations(rows, evaluateFixtureRecommendations, options);
}

export function replayRecommendations(rows, predict, {modelVersion, holdoutStart, holdoutOnly = false} = {}) {
  if (!modelVersion || !/^\d{4}-\d{2}-\d{2}$/.test(holdoutStart ?? "") ||
    normalizeFixtureDate(holdoutStart) !== holdoutStart) {
    throw Error("Model version and ISO holdout date required");
  }
  const {matches, diagnostics} = buildHistoricalMatchHistory(rows);
  const dated = matches.sort((a, b) => a.normalizedDate.localeCompare(b.normalizedDate));
  const events = [];
  const candidateEvents = [];
  const prior = [];
  let sameDay = [];
  let day = null;
  let explicitCandidateFixtures = 0;

  for (const match of dated) {
    const date = match.normalizedDate;
    if (date !== day) {
      prior.push(...sameDay);
      sameDay = [];
      day = date;
    }

    if (holdoutOnly && date < holdoutStart) {
      sameDay.push({...match, DATE: date});
      continue;
    }

    const {COUNTRY, LEAGUE, HOME_TEAM, AWAY_TEAM} = match;
    const fixture = {DATE: date, COUNTRY, LEAGUE, HOME_TEAM, AWAY_TEAM};
    if (match.TEAM_CATEGORY) fixture.TEAM_CATEGORY = match.TEAM_CATEGORY;
    const prediction = predict(prior.map(past => ({...past})), {...fixture});
    const explicit = Array.isArray(prediction?.candidates) || Array.isArray(prediction?.ranked);
    const pick = explicit ? prediction.selected ?? prediction.best : prediction;
    const candidates = explicit ? prediction.candidates ?? prediction.ranked : pick ? [pick] : [];
    if (explicit) explicitCandidateFixtures++;

    const event = candidate => {
      const recommendation = candidate?.recommendation;
      const key = marketKey(candidate ?? {}, fixture)?.replace(/^(Over|Under)/, side => side.toLowerCase()) ?? null;
      const side = candidate?.teamForBet === HOME_TEAM ? "home" :
        candidate?.teamForBet === AWAY_TEAM ? "away" : null;
      const coverage = recommendation?.coverage ?? recommendation?.dc12Evidence?.composition ??
        recommendation?.opponentEvidence?.coverage ?? null;
      const correct = key === "SW" && side ? match.outcome === (side === "home" ? "H" : "A") :
        key === "1X" ? match.outcome !== "A" : key === "X2" ? match.outcome !== "H" :
        key ? evaluateRecommendationOutcome(recommendation?.bet, match) : null;
      return {
        fixtureKey: match.fixtureKey, date, modelVersion, holdout: date >= holdoutStart,
        market: candidate?.type ?? null, marketKey: key, selection: recommendation?.bet ?? null,
        score: recommendation?.modelScore ?? recommendation?.confidence ?? null,
        risk: candidate?.riskLevel ?? null, evidenceRisk: candidate?.evidenceRisk ?? null,
        marketEligible: recommendation?.eligible ?? null, stakeEligible: candidate?.stakeEligible ?? null,
        ticketReady: Boolean(isTicketReady(candidate)),
        rejectionIds: candidate?.rejectionDetails?.map(reason => reason.id) ?? [],
        chosen: Boolean(pick?.stakeEligible && candidate?.type === pick.type &&
          recommendation?.bet === pick.recommendation?.bet),
        correct, side, coverage,
        marketReason: recommendation?.reason ?? null,
        sample: recommendation?.totalBets ?? recommendation?.totalGames ?? null,
        scoreEvidence: recommendation?.scoreEvidence ?? null,
        evidenceSource: recommendation?.evidenceSource ?? recommendation?.dc12Evidence?.source ?? null,
        evidenceFactors: candidate?.evidenceFactors?.map(factor => factor.id) ?? [],
        components: recommendation?.modelComponents ?? recommendation?.components ?? null,
        weights: recommendation?.modelWeights ?? recommendation?.effectiveWeights ?? recommendation?.weights ?? null,
        opponent: recommendation?.opponentEvidence ?? null,
        drawAdjustment: recommendation?.dc12Evidence?.adjustment ?? null,
      };
    };
    const selected = event(pick);
    if (!selected.chosen) selected.correct = null;
    events.push(selected);
    candidateEvents.push(...candidates.map(event));
    sameDay.push({...match, DATE: date});
  }

  const holdout = events.filter(event => event.holdout);
  const candidateHoldout = candidateEvents.filter(event => event.holdout);
  const rejected = candidateHoldout.filter(event => event.stakeEligible === false);
  const byCandidate = (rows, key) => group(rows, key, true);
  const market = event => event.marketKey ?? "Unknown";
  const eligible = event => String(event.stakeEligible);
  const risk = event => event.risk ?? "Unknown";
  return {
    events, candidateEvents, excludedDates: diagnostics.invalidDates.length, diagnostics,
    development: summarize(events.filter(event => !event.holdout)),
    holdout: summarize(holdout),
    byMarket: group(holdout, event => event.market ?? "None"),
    byRisk: group(holdout, risk),
    byTicketReadiness: group(holdout, event => String(event.ticketReady)),
    byScore: group(holdout, event => scoreBand(event.score, 10)),
    candidateHoldout: summarize(candidateHoldout, true),
    rejectedHoldout: summarize(rejected, true),
    rejectedByMarket: byCandidate(rejected, market),
    candidateByMarket: byCandidate(candidateHoldout, market),
    candidateByMarketScore: byCandidate(candidateHoldout, event => market(event) + ":" + scoreBand(event.score, 5)),
    candidateByRisk: byCandidate(candidateHoldout, risk),
    candidateByEligibility: byCandidate(candidateHoldout, eligible),
    candidateByMarketEligibility: byCandidate(candidateHoldout, event => market(event) + ":" + eligible(event)),
    inputAvailability: {
      historicalResults: dated.length > 0, originalOdds: false, originalStandings: false, originalForm: false,
      explicitCandidateFixtures, fixtureCount: dated.length,
      scope: "Historical-results replay on selected betting fixtures. Observed accuracy is descriptive. Candidate rows from the same fixture are correlated.",
    },
  };
}
