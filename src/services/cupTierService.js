// Experimental model points from the stronger Sheet3 scenario, not a probability.
const cupReference = 92;
const tier = value => /^[1-5]$/.test(String(value).trim()) ? Number(value) : null;

export function cupReview(bet, candidate) {
  const country = String(bet.COUNTRY ?? "").trim();
  const competition = String(bet.LEAGUE ?? "").trim();
  if (!country || !competition || !/^cup$/i.test(String(bet.TOTAL_TEAMS_IN_LEAGUE).trim()) ||
      /international|world|europe|africa$|asia$|continental|uefa|fifa|concacaf|conmebol|\b(afc|caf|ofc)\b/i.test(competition) ||
      /^(international|world|europe|africa|asia|oceania|north america|south america)$/i.test(country) ||
      !/\b(cup|copa|coppa|coupe|pokal|beker|trophy|shield)\b/i.test(competition)) return null;

  const home = tier(bet.HOME_LEAGUE_TIER);
  const away = tier(bet.AWAY_LEAGUE_TIER);
  const gap = Math.abs(home - away);
  if (!home || !away || gap < 2) return null;
  const side = home < away ? "home" : "away";
  const odds = Number(side === "home" ? bet.ODDS1 : bet.ODDS2);
  const other = Number(side === "home" ? bet.ODDS2 : bet.ODDS1);
  if (candidate.side !== side || !(odds > 1 && odds <= 1.2) ||
      ![other, Number(bet.ODDSX)].every(price => Number.isFinite(price) && price > odds)) return null;

  const original = candidate.confidence;
  // Straight wins use modelComponents and have no venue fallback penalty.
  const recent = (candidate.modelComponents ?? candidate.components)[1];
  const formWeight = (candidate.modelWeights ?? candidate.weights)[1];
  const formShare = gap * 0.125;
  const tierScore = 50 + 10 * gap;
  const adjustment = recent == null ? 0 :
    (tierScore - recent) * formShare * formWeight * (candidate.fallbackMultiplier ?? 1);
  const adjusted = (original + adjustment + cupReference) / 2;
  return {home, away, gap, odds, original, adjustment, cupReference, adjusted};
}
