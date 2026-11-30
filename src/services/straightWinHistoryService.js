// Venue-specific match statistics, with all-venue fallback only when empty.
const norm = value => String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
export function getStraightWinHistory(matches, team, country, league, venue) {
  const name = norm(team);
  const eligible = matches.filter(m => norm(m.COUNTRY) === norm(country) && norm(m.LEAGUE) === norm(league) && (norm(m.HOME_TEAM) === name || norm(m.AWAY_TEAM) === name));
  const preferred = eligible.filter(m => norm(venue === "home" ? m.HOME_TEAM : m.AWAY_TEAM) === name);
  const selected = preferred.length ? preferred : eligible;
  const wins = selected.filter(m => (norm(m.HOME_TEAM) === name && m.outcome === "H") || (norm(m.AWAY_TEAM) === name && m.outcome === "A")).length;
  return { wins, total: selected.length };
}
