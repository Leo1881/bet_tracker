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
  // Absolute points are unavailable. Bound the unknown bottom team's points
  // using the standard three-points-per-win system and both teams' games played.
  // Only recognise a strong advantage if it holds throughout that interval.
  const maxBottom = Math.min(3*hg-hb, 3*ag-ab);
  if (maxBottom < 0) return neutral("Points exceed possible totals");
  const ppgAt = bottom => (bottom+hb)/hg-(bottom+ab)/ag;
  const low = Math.min(ppgAt(0),ppgAt(maxBottom));
  const high = Math.max(ppgAt(0),ppgAt(maxBottom));
  const direction = gap > 0 ? 1 : gap < 0 ? -1 : 0;
  const conservativeGap = direction === 1 ? low : direction === -1 ? -high : 0;
  const strong = relativeGap*maturity >= config.relativeGap && conservativeGap*maturity >= config.pointsGapPerGame;
  return { homePos, awayPos, maturity, relativeGap, conservativeGap, direction, favored: strong ? (direction > 0 ? "home" : "away") : null, strong, reason: `Positions ${homePos}/${awayPos} of ${size}; points gap ${Math.abs(gap)}; games played ${hg}/${ag}; home-minus-away points per game range ${low.toFixed(2)} to ${high.toFixed(2)}` };
}
