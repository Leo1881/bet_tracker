// Provisional contextual standings safeguard; thresholds require backtesting.
export const standingsDefaults = { relativeGap: 0.30, pointsGapPerGame: 0.5, maturityGames: 10 };
const number = v => v == null || String(v).trim() === "" || !/^\d+$/.test(String(v).trim()) ? null : Number(v);
export function assessStandings(bet, config = standingsDefaults) {
  const size = number(bet.TOTAL_TEAMS_IN_LEAGUE);
  const homePos = number(bet.HOME_TEAM_POSITION_NUMBER);
  const awayPos = number(bet.AWAY_TEAM_POSITION_NUMBER);
  const hg = number(bet.HOME_TEAM_GAMES_PLAYED), ag = number(bet.AWAY_TEAM_GAMES_PLAYED);
  const ht = number(bet.HOME_TEAM_POINTS_FROM_TOP), at = number(bet.AWAY_TEAM_POINTS_FROM_TOP);
  const hb = number(bet.HOME_TEAM_POINTS_FROM_BOTTOM), ab = number(bet.AWAY_TEAM_POINTS_FROM_BOTTOM);
  const neutral = reason => ({ homePos, awayPos, favored: null, strong: false, reason });
  if (!size || size < 2 || !homePos || !awayPos || homePos > size || awayPos > size) return neutral("Missing or invalid league positions");
  if (!hg || !ag || [ht,at,hb,ab].some(v => v === null)) return neutral("Incomplete points or games played");
  const gap = at - ht;
  if (gap !== hb - ab || Math.sign(gap) !== Math.sign(awayPos-homePos)) return neutral("Inconsistent standings points or positions");
  const maturity = Math.min(1, Math.min(hg,ag)/config.maturityGames);
  const relativeGap = Math.abs(awayPos-homePos)/(size-1);
  // Unequal games played: do not infer comparable points per game from gaps alone.
  const strong = hg === ag && relativeGap*maturity >= config.relativeGap && Math.abs(gap)/hg*maturity >= config.pointsGapPerGame;
  return { homePos, awayPos, favored: strong ? (gap > 0 ? "home" : "away") : null, strong, reason: `Positions ${homePos}/${awayPos} of ${size}; points gap ${Math.abs(gap)}; games played ${hg}/${ag}` };
}
