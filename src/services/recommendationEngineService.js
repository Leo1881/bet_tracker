import {applyHybrid10, hybridVersion} from "./hybrid10Service";
import {teamCategory} from "../utils/teamCategory";
import { applyLeagueMarkets } from "./leagueMarketService";
import { cupReview } from "./cupTierService";
import {normalizeFixtureDate} from "../utils/fixtureDate";
import { contextualScore } from "./recentFormService";
import { getStraightWinHistory, opponentHistorySupport } from "./straightWinHistoryService";
import { teamEvidence, preferredTeamSample } from "./teamEvidenceService";
import { assessStandings } from "./standingsService";
import { evaluateDoubleChance } from "./doubleChanceService";
import { dc12Defaults, evaluateDoubleChance12 } from "./doubleChance12Service";
import { evaluateOverUnder, goalDefaults } from "./overUnderService";
import { getEarlySeasonInfo } from "./earlySeasonService";
import { assessCandidate, selectBest } from "./finalSelectionService";

const calculateWilsonScore = (wins, total) => {
  if (total === 0 || wins === 0) return 0;
  const n = total;
  const p = wins / total;
  const z = 1.96; // 95% confidence level
  return (
    (p +
      (z * z) / (2 * n) -
      z * Math.sqrt((p * (1 - p) + (z * z) / (4 * n)) / n)) /
    (1 + (z * z) / n)
  );
};


const historicalRate = value => value === null ? "unavailable" : value.toFixed(1) + "%";

function analyzeStraightWin(bet, form, matches) {
  const table = assessStandings(bet);
  const {COUNTRY: country, LEAGUE: league} = bet;
  const statistics = ["home", "away"].map(side => {
    const team = bet[side === "home" ? "HOME_TEAM" : "AWAY_TEAM"];
    const opponent = bet[side === "home" ? "AWAY_TEAM" : "HOME_TEAM"];
    const {wins, total} = getStraightWinHistory(matches, team, country, league, side);
    const source = teamEvidence(matches, team, country, league, preferredTeamSample, side).source;
    const successRate = total ? 100 * wins / total : null;
    const wilsonLowerBound = total ? 100 * calculateWilsonScore(wins, total) : null;
    const baseline = total ? 0.75 * wilsonLowerBound + 0.25 * successRate : null;
    const history = opponentHistorySupport(matches, team, opponent, country, league, side, "SW", baseline, calculateWilsonScore);
    const context = contextualScore(total ? history.score : null, bet, form, side, "SW", table, total);
    return {side, team, wins, total, source, successRate, wilsonLowerBound, history, context};
  });

  const alternatives = statistics.map((team, index) => {
    const other = statistics[1 - index];
    const gap = team.wilsonLowerBound - other.wilsonLowerBound;
    const hasSample = team.total >= 3;
    const separated = other.total < 3 || gap > 5;
    const tableBlocks = table.favored === other.side && team.total < 8 &&
      (other.total < 3 || gap <= 15);
    const fallback = team.total < 3 && other.total < 3 && table.strong && table.favored === team.side;
    const eligible = (hasSample && separated && !tableBlocks) || fallback;
    const reason = fallback ? "Standings fallback with limited historical evidence" :
      !hasSample ? "Fewer than three historical fixtures" :
      !separated ? "Insufficient historical Wilson separation" :
      tableBlocks ? "Insufficient evidence to override the standings" : "Historical Wilson separation satisfied";
    return {
      side: team.side, bet: team.team, eligible, reason,
      confidence: fallback ? 45 : team.context.score,
      winRate: team.successRate, wilsonWinRate: team.wilsonLowerBound, totalBets: team.total,
      teamStatistics: statistics.map(({history, context, ...stats}) => stats),
      evidenceSource: team.source, opponentEvidence: team.history.evidence,
      modelComponents: fallback ? [null, null, 45] : team.context.parts,
      modelWeights: fallback ? [0, 0, 1] : team.context.effectiveWeights,
      reasoning: statistics.map(t =>
        `${t.team}: ${t.wins}/${t.total} wins, historical success ${historicalRate(t.successRate)}, historical Wilson lower bound ${historicalRate(t.wilsonLowerBound)}`
      ).join(". ") + "." + team.context.note + team.history.note,
    };
  });

  const selected = alternatives.find(option => option.eligible);
  return {...(selected ?? {bet: "No clear winner", confidence: 0, eligible: false}), alternatives};
}

function analyzeDoubleChance(matches, bet, form) {
  const assessment = evaluateDoubleChance(matches, bet, form, calculateWilsonScore);
  const selected = assessment.selected;
  const alternatives = assessment.candidates;
  const comparison = alternatives.map(c => `${c.team}: ${c.unbeaten}/${c.total} unbeaten, historical Wilson lower bound ${c.total ? c.base.toFixed(1)+"%" : "unavailable"}, model score ${c.confidence.toFixed(1)}`).join("; ");
  if (!selected) return {
    bet: "No clear winner",
    confidence: 0,
    successRate: null,
    wilsonWinRate: null,
    totalBets: 0,
    alternatives,
    selectionDiagnostics: assessment.selectionDiagnostics,
    reasoning: `Insufficient or closely matched Double Chance evidence. ${comparison}`,
  };
  return {
    bet: `${selected.team} or Draw`,
    confidence: selected.confidence,
    successRate: selected.rate,
    wilsonWinRate: selected.base,
    totalBets: selected.total,
    selectedSide: selected.side,
    dcConfidenceSource: "dc_history",
    evidenceSource: selected.evidenceSource,
    alternatives,
    selectionDiagnostics: assessment.selectionDiagnostics,
    reasoning: `${comparison}. Selected ${selected.side === "home" ? "1X" : "X2"} using ${selected.venueSpecific ? "venue-specific" : "all-venue fallback"} history. ${assessment.standings}.${selected.reason}`,
  };
}

// Double Chance 12 (Home/Away - no draw): wins when either team wins, loses on draw.
// Only recommended when draw rate is low (score-based detection via HOME_SCORE === AWAY_SCORE).
function analyzeDoubleChance12(matches, bet, form, maxImpliedDraw) {
  const a = evaluateDoubleChance12(matches, bet, form, calculateWilsonScore, {...dc12Defaults, maxImpliedDraw});
  const pct = v => v === null ? "unavailable" : (100*v).toFixed(1)+"%";
  return {
    bet: "Home or Away",
    eligible: a.eligible,
    confidence: a.adjustment.afterPenalty,
    successRate: a.sample.rate === null ? null : 100*(1-a.sample.rate),
    wilsonWinRate: a.sample.total ? a.base : null,
    totalBets: a.sample.total,
    dc12Evidence: a,
    marketReasons: a.marketReasons,
    reason: a.reason,
    reasoning: `${a.reason}. Draw rate ${pct(a.sample.rate)} from ${a.sample.total} ${a.source}; home ${pct(a.homeStats.rate)}, away ${pct(a.awayStats.rate)}, venue ${pct(a.venueStats.rate)}, recent ${pct(a.recentRate)}, odds-implied ${pct(a.impliedDraw)}. Standings (context only): ${a.standings}.`,
  };
}

function analyzeOverUnder(matches, bet, includeUnder) {
  const a = evaluateOverUnder(matches, bet, calculateWilsonScore, {...goalDefaults, includeUnder});
  const fmt = v => v === null ? "unavailable" : v.toFixed(2);
  const details = `Home scored/conceded ${fmt(a.home.scored)}/${fmt(a.home.conceded)}; away ${fmt(a.away.scored)}/${fmt(a.away.conceded)}. Estimated total ${fmt(a.estimatedGoals)}; recent selected-fixture estimate ${fmt(a.recentEstimate)}. ${a.candidates[0].mandatoryRejected ? a.candidates[0].reason+". " : ""}Actual goal-market odds unavailable.`;
  if (!a.selected) return {bet:"No clear trend",confidence:0,avgGoals:a.avgGoals,totalGames:a.total,alternatives:a.candidates,reasoning:"No eligible goal line. "+details};
  const p=a.selected;
  return {...p,avgGoals:a.avgGoals,totalGames:a.total,totalBets:a.total,alternatives:a.candidates,
    ...(p.direction==="OVER"?{overRate:p.successRate,overWilsonRate:p.wilsonWinRate}:{underRate:p.successRate,underWilsonRate:p.wilsonWinRate}),
    reasoning:`${p.hits}/${a.total} unique fixtures supported ${p.bet}; historical success ${p.successRate.toFixed(1)}%, historical Wilson lower bound ${p.wilsonWinRate.toFixed(1)}%. ${details}`};
}

// The live UI and historical replay share market assessment and final selection.
export function evaluateFixtureRecommendations(...args) {
  return {...applyHybrid10(evaluateMarkets({includeUnder: false, maxImpliedDraw: 0.20}, ...args), args[1]), engineVersion: hybridVersion};
}

// Preserve the previous v4 policy for read-only comparisons.
export function evaluateBaseline(...args) {
  return evaluateMarkets({includeUnder: true}, ...args);
}

function evaluateMarkets({includeUnder, maxImpliedDraw}, history, bet, isTeamBlacklisted = () => false, asOf = null) {
  const {HOME_TEAM: homeTeam, AWAY_TEAM: awayTeam} = bet;
  const targetDate = normalizeFixtureDate(bet.DATE, bet.BET_ID);
  const category = teamCategory(bet.TEAM_CATEGORY);
  const matches = history.filter(match => {
    if (teamCategory(match.TEAM_CATEGORY) !== category) return false;
    const date = match.normalizedDate ?? normalizeFixtureDate(match.DATE, match.BET_ID);
    return date && targetDate && date < targetDate;
  });

  // Extract recent form data before analysis
  // Support both new individual result columns and old aggregate columns (backward compatibility)
  const getFormDataFromResults = (
    result5,
    result4,
    result3,
    result2,
    result1,
  ) => {
    const results = [result5, result4, result3, result2, result1]
      .filter((r) => r && typeof r === "string")
      .map((r) => r.toUpperCase().trim());

    return {
      wins: results.filter((r) => r === "W").length,
      draws: results.filter((r) => r === "D").length,
      losses: results.filter((r) => r === "L").length,
      sequence: results, // Store sequence for advanced analysis
      slots: [result5, result4, result3, result2, result1],
    };
  };

  // Try new individual result columns first, fallback to old aggregate columns
  const homeFormFromResults = getFormDataFromResults(
    bet.LAST_5_RESULT_HOME,
    bet.LAST_4_RESULT_HOME,
    bet.LAST_3_RESULT_HOME,
    bet.LAST_2_RESULT_HOME,
    bet.LAST_1_RESULT_HOME,
  );

  const awayFormFromResults = getFormDataFromResults(
    bet.LAST_5_RESULT_AWAY,
    bet.LAST_4_RESULT_AWAY,
    bet.LAST_3_RESULT_AWAY,
    bet.LAST_2_RESULT_AWAY,
    bet.LAST_1_RESULT_AWAY,
  );

  // Use new columns if available, otherwise use old aggregate columns
  const earlySeasonInfo = getEarlySeasonInfo(bet);
  const recentFormData = {
    homeWins:
      homeFormFromResults.sequence.length > 0
        ? homeFormFromResults.wins
        : parseInt(bet.LAST_5_WINS_HOME) || 0,
    homeDraws:
      homeFormFromResults.sequence.length > 0
        ? homeFormFromResults.draws
        : parseInt(bet.LAST_5_DRAWS_HOME) || 0,
    homeLosses:
      homeFormFromResults.sequence.length > 0
        ? homeFormFromResults.losses
        : parseInt(bet.LAST_5_LOSSES_HOME) || 0,
    homeFormSlots: homeFormFromResults.slots,
    homeSequence: homeFormFromResults.sequence, // Store sequence for sequence-based analysis
    awayWins:
      awayFormFromResults.sequence.length > 0
        ? awayFormFromResults.wins
        : parseInt(bet.LAST_5_WINS_AWAY) || 0,
    awayDraws:
      awayFormFromResults.sequence.length > 0
        ? awayFormFromResults.draws
        : parseInt(bet.LAST_5_DRAWS_AWAY) || 0,
    awayLosses:
      awayFormFromResults.sequence.length > 0
        ? awayFormFromResults.losses
        : parseInt(bet.LAST_5_LOSSES_AWAY) || 0,
    awayFormSlots: awayFormFromResults.slots,
    awaySequence: awayFormFromResults.sequence, // Store sequence for sequence-based analysis
    formSource: bet.formSource || "current",
    formSeasonLabel: bet.formSeasonLabel || null,
    homeGamesPlayed: earlySeasonInfo.homeGamesPlayed,
    awayGamesPlayed: earlySeasonInfo.awayGamesPlayed,
    isEarlySeason: earlySeasonInfo.isEarlySeason,
  };

  // Analyze straight win recommendation
  const straightWinRecommendation = analyzeStraightWin(bet, recentFormData, matches);

  const doubleChanceRecommendation = analyzeDoubleChance(matches, bet, recentFormData);
  const overUnderRecommendation = analyzeOverUnder(matches, bet, includeUnder);
  const doubleChance12Recommendation = analyzeDoubleChance12(matches, bet, recentFormData, maxImpliedDraw);

  const blocked = bet.recommendation?.includes("Avoid") === true;
  const straightOptions = straightWinRecommendation.alternatives.map(recommendation => ({
    type: "Straight Win", teamForBet: recommendation.bet, recommendation,
  }));
  const dc = doubleChanceRecommendation;
  const dcOptions = (dc.alternatives ?? []).map(candidate => ({
    type: "Double Chance",
    teamForBet: candidate.team,
    recommendation: {
      ...candidate,
      selectionDiagnostics: dc.selectionDiagnostics,
      bet: candidate.team + " or Draw",
      successRate: candidate.rate,
      wilsonWinRate: candidate.base,
      totalBets: candidate.total,
      marketRankingScore: candidate.rank,
      selectionAllowed: candidate.side === dc.selectedSide,
      selectionReason: candidate.selectionReason,
    },
  }));
  const totals = (overUnderRecommendation.alternatives ?? []).map(candidate => ({
    type: "Over/Under",
    recommendation: {...candidate, totalGames: overUnderRecommendation.totalGames, reasoning: candidate.reason},
  }));
  const options = [
    ...straightOptions,
    ...dcOptions,
    {type: "Double Chance 12", recommendation: doubleChance12Recommendation},
    ...totals,
  ];
  const candidates = options.map(option => {
    const teamForBet = option.teamForBet ?? null;
    const blacklisted = teamForBet ? isTeamBlacklisted(teamForBet) :
      isTeamBlacklisted(homeTeam) || isTeamBlacklisted(awayTeam);
    const recommendation = blocked ? {
      ...option.recommendation, eligible: false, reason: bet.recommendation, selectionReason: bet.recommendation,
      marketReasons: [{id: "upstream-avoid", reason: bet.recommendation}],
    } : option.recommendation;
    const card = assessCandidate({...option, recommendation, teamForBet}, bet, recentFormData, blacklisted);
    if (blocked || !["Straight Win", "Double Chance"].includes(option.type)) return card;

    // Re-score both markets independently before final ranking. Preserve non-score exclusions.
    const review = cupReview(bet, recommendation);
    if (!review) return card;
    const applied = !card.marketReasons.length &&
      card.selectionRejections.every(reason => reason.id === "model-score");
    const reviewed = {...recommendation, cupReview: {...review, applied}};
    if (applied) reviewed.confidence = review.adjusted;
    return assessCandidate({...option, recommendation: reviewed, teamForBet}, bet, recentFormData, blacklisted);
  });
  const reviewed = applyLeagueMarkets(candidates, matches, bet, asOf);
  const {ranked, best} = selectBest(reviewed, bet);
  return {ranked, best, earlySeasonInfo, recentFormData,
    straightWinRecommendation, doubleChanceRecommendation, doubleChance12Recommendation, overUnderRecommendation};
}
