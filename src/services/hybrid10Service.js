// Reconstructed from the six observed transitions. The original calibration
// code was unavailable. Use stronger prior evidence as a conservative gate.
export const hybridVersion = "recommendation-v5@hybrid10-reconstructed";

function alternatives(best) {
  if (best.marketKey === "SW") {
    if (best.recommendation.side === "home") return ["1X", "Over 1.5"];
    if (best.recommendation.side === "away") return ["12"];
  }
  if (best.marketKey === "Under 4.5") return ["1X", "X2"];
  if (best.marketKey === "Over 1.5") return ["1X"];
  return [];
}

export function applyHybrid10(selection) {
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
