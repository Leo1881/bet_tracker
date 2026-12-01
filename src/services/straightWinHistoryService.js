import {teamEvidence,preferredTeamSample} from "./teamEvidenceService";
// Venue-specific match statistics, with all-venue fallback only when empty.
const norm = value => String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
export function getStraightWinHistory(matches, team, country, league, venue) {
  const name = norm(team);
  const evidence=teamEvidence(matches,team,country,league,preferredTeamSample,venue);
  const selected=evidence.rows;
  const wins = selected.filter(m => (norm(m.HOME_TEAM) === name && m.outcome === "H") || (norm(m.AWAY_TEAM) === name && m.outcome === "A")).length;
  return { wins, total: selected.length };
}
