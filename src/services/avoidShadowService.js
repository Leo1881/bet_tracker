// Observe final rejections only. Never return a card that can enter a ticket.
export function avoidShadow(best, ranked, fixture) {
  if (best?.recommendation?.bet !== "AVOID") return null;
  let a = null;
  let b = null;
  for (const card of ranked) {
    const {marketKey: market, recommendation: r, minimumScore, rejectionDetails} = card;
    if (card.stakeEligible !== false || rejectionDetails?.length !== 1 ||
        !["1X", "X2", "12"].includes(market) || !Number.isFinite(minimumScore) ||
        !Number.isFinite(r?.modelScore)) continue;

    const [reason] = rejectionDetails;
    const score = r.modelScore;
    const gap = minimumScore - score;
    const pick = {market, bet: r.bet, score, minimumScore, history: r.totalBets};

    if (market !== "12" && r.eligible === false && gap <= 0 &&
        [0, 1, 2].includes(r.totalBets) && reason.id === "market" &&
        reason.reason === "Fewer than three historical fixtures") {
      const prices = [fixture.ODDS1, fixture.ODDS2, fixture.ODDSX].map(Number);
      const [home, away, draw] = prices;
      const odds = market === "1X" ? home : away;
      const opponent = market === "1X" ? away : home;
      if (prices.every(p => Number.isFinite(p) && p > 1) &&
          odds <= 1.30 && odds < opponent && odds < draw && (!a || score > a.score)) {
        a = {...pick, rule: "A", favouriteWinOdds: odds};
      }
    }

    if (r.eligible === true && reason.id === "model-score" && gap > 0 && gap <= 3 &&
        (!b || score > b.score)) {
      b = {...pick, rule: "Restricted B", gap};
    }
  }
  return {version: "avoid-shadow-v1", pick: a ?? b};
}
