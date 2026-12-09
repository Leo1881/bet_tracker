import {fixtureCoverage, teamEvidence, preferredTeamSample} from "./teamEvidenceService";
// Venue-specific match statistics, with all-venue fallback only when empty.
const norm = value => String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
export function getStraightWinHistory(matches, team, country, league, venue) {
  const name = norm(team);
  const evidence=teamEvidence(matches,team,country,league,preferredTeamSample,venue);
  const selected=evidence.rows;
  const wins = selected.filter(m => (norm(m.HOME_TEAM) === name && m.outcome === "H") || (norm(m.AWAY_TEAM) === name && m.outcome === "A")).length;
  return { wins, total: selected.length };
}

 // Independent opponent evidence: exclude fixtures already used for the selected team.
export function opponentHistorySupport(matches, team, opponent, country, league, side, market, base, wilson) {
  const own=teamEvidence(matches,team,country,league,preferredTeamSample,side).rows;
  const other=teamEvidence(matches,opponent,country,league,preferredTeamSample,side==="home"?"away":"home");
  const used=new Set(own);
  const rows=other.rows.filter(m=>!used.has(m));
  const name=norm(opponent);
  const losses=rows.filter(m=>(norm(m.HOME_TEAM)===name&&m.outcome==="A")||(norm(m.AWAY_TEAM)===name&&m.outcome==="H")).length;
  const draws=rows.filter(m=>m.outcome==="D").length;
  const hits=losses+(market==="DC"?draws:0);
  const coverage=side==="home"?fixtureCoverage(own,other.rows):fixtureCoverage(other.rows,own);
  const evidence={coverage,total:rows.length,hits,shared:other.rows.length-rows.length,source:other.source,successRate:rows.length?100*hits/rows.length:null};
  if(rows.length<3)return {score:base,evidence:{...evidence,weight:0},note:" Independent opponent history insufficient ("+rows.length+" fixtures)."};
  const rate=100*hits/rows.length;
  const support=75*wilson(hits,rows.length)+0.25*rate;
  // Provisional bounded weight; no independent opponent evidence means no adjustment.
  const weight=0.15*Math.min(1,rows.length/7);
  return {score:base*(1-weight)+support*weight,evidence:{...evidence,weight,support},note:" Opponent "+(market==="DC"?"non-win":"loss")+" history: "+hits+"/"+rows.length+" ("+other.source+"); independent evidence."};
}
