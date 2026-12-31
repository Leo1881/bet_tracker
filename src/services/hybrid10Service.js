// Reconstructed from the remaining observed transitions. The original calibration
// code was unavailable. Use stronger prior evidence as a conservative gate.
export const hybridVersion = "recommendation-v7@hybrid10-rule-a";

function alternatives(best) {
  if (best.marketKey === "SW") {
    if (best.recommendation.side === "home") return ["1X", "Over 1.5"];
    if (best.recommendation.side === "away") return ["12"];
  }
  if (best.marketKey === "Over 1.5") return ["1X"];
  return [];
}

export function applyHybrid10(selection, fixture) {
  if (fixture && selection.best?.recommendation?.bet === "AVOID") return recoverRuleA(selection, fixture);
  const {best, ranked} = selection;
  // Preserve an existing favourite-or-draw promotion. Never chain switches.
  if (!best?.stakeEligible || best.rankingChange) return selection;
  const allowed = alternatives(best);
  const original = best.recommendation.wilsonWinRate;
  if (!allowed.length || !Number.isFinite(original)) return selection;
  const index = ranked.findIndex(card => {
    const bound = card.recommendation.wilsonWinRate;
    return card.stakeEligible && allowed.includes(card.marketKey) &&
      Number.isFinite(bound) && bound > original;
  });
  if (index < 1) return selection;
  const promoted = ranked[index];
  const bound = promoted.recommendation.wilsonWinRate;
  const change = {
    rule: "hybrid10-reconstructed", originalMarket: best.marketKey,
    originalPick: best.recommendation.bet, originalScore: best.recommendation.modelScore,
    promotedFrom: index + 1, promotedMarket: promoted.marketKey,
    promotedPick: promoted.recommendation.bet, originalWilson: original, promotedWilson: bound,
  };
  const next = {
    ...promoted, rankingChange: change,
    selectionReason: `Hybrid 10 preferred ${change.promotedPick} over ${change.originalPick}. Both qualified. The historical Wilson lower bound was ${bound.toFixed(2)}% versus ${original.toFixed(2)}%.`,
  };
  return {...selection, best: next, ranked: [next, ...ranked.slice(0,index), ...ranked.slice(index+1)]};
}

// Rule A applies only after the normal selection has exhausted eligible picks.
function recoverRuleA(selection, fixture) {
  const {ranked} = selection;
  const prices = [fixture.ODDS1, fixture.ODDS2, fixture.ODDSX].map(Number);
  if (!prices.every(p => Number.isFinite(p) && p > 1)) return selection;
  const [home, away, draw] = prices;
  const odds = Math.min(home, away);
  if (home === away || odds >= draw || odds > 1.30) return selection;

  const target = home < away ? "1X" : "X2";
  const reason = "Fewer than three historical fixtures";
  let candidate;
  for (const card of ranked) {
    const {recommendation: r, minimumScore, rejectionDetails} = card;
    if (card.marketKey !== target || card.stakeEligible !== false ||
        r?.eligible !== false || ![0, 1, 2].includes(r.totalBets) ||
        !Number.isFinite(minimumScore) || !Number.isFinite(r.modelScore) ||
        r.modelScore < minimumScore || rejectionDetails?.length !== 1 ||
        rejectionDetails[0].id !== "market" || rejectionDetails[0].reason !== reason) continue;
    if (!candidate || r.modelScore > candidate.recommendation.modelScore) candidate = card;
  }
  if (!candidate) return selection;

  const r = candidate.recommendation;
  const selectionReason = `Rule A recovered ${r.bet} from AVOID. The favourite's win odds were ${odds.toFixed(2)} and the score met the minimum. Only ${r.totalBets} of 3 required historical fixtures were available.`;
  const best = {
    ...candidate, stakeEligible: true, adjustedScore: r.modelScore, bestBetScore: r.modelScore,
    eligibilityReasons: [], rejectionDetails: [], marketReasons: [], selectionReason,
    recommendation: {...r, eligible: true, selectionAllowed: true, marketReasons: [], selectionReason, reasoning: selectionReason},
    rankingChange: {rule: "avoid-rule-a", originalPick: "AVOID", promotedMarket: target,
      promotedPick: r.bet, favouriteWinOdds: odds, originalRejections: candidate.rejectionDetails},
  };
  return {...selection, best, ranked: [best, ...ranked.filter(card => card !== candidate)]};
}
