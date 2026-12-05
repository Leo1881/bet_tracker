import {fixtureEvidence} from "./teamEvidenceService";
const norm=v=>String(v??"").trim().toLowerCase().replace(/\s+/g," ");
export const goalDefaults={minSample:7,minWilson:60,minScoring:1.5};
const avg=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:null;
export function scoringStats(rows,team){
 const name=norm(team);
 const scored=rows.map(m=>norm(m.HOME_TEAM)===name?Number(m.HOME_SCORE):Number(m.AWAY_SCORE));
 const conceded=rows.map(m=>norm(m.HOME_TEAM)===name?Number(m.AWAY_SCORE):Number(m.HOME_SCORE));
 return {total:rows.length,scored:avg(scored),conceded:avg(conceded)};
}
export function evaluateOverUnder(matches,bet,wilson,config=goalDefaults){
 const evidence=fixtureEvidence(matches,bet,config.minSample);
 const h=evidence.home.rows,a=evidence.away.rows,combined=evidence.combined;
 const hv=h.filter(m=>norm(m.HOME_TEAM)===norm(bet.HOME_TEAM)),av=a.filter(m=>norm(m.AWAY_TEAM)===norm(bet.AWAY_TEAM));
 const home=scoringStats(h,bet.HOME_TEAM),away=scoringStats(a,bet.AWAY_TEAM);
 const homeVenue=scoringStats(hv,bet.HOME_TEAM),awayVenue=scoringStats(av,bet.AWAY_TEAM);
 const hs=hv.length>=3?homeVenue:home,as=av.length>=3?awayVenue:away;
 const estimate=(x,y)=>x.total&&y.total?(x.scored+y.conceded+y.scored+x.conceded)/2:null;
 const estimatedGoals=estimate(hs,as);
 // Only use unambiguous ISO dates for recent scoring; these are selected historical fixtures, not actual last five league games.
 const recent=(rows,team)=>scoringStats(rows.filter(m=>/^\d{4}-\d{2}-\d{2}$/.test(String(m.DATE))&&/^\d{4}-\d{2}-\d{2}$/.test(String(bet.DATE))&&String(m.DATE)<String(bet.DATE)).sort((x,y)=>String(y.DATE).localeCompare(String(x.DATE))).slice(0,5),team);
 const hr=recent(h,bet.HOME_TEAM),ar=recent(a,bet.AWAY_TEAM);
 const recentEstimate=hr.total>=3&&ar.total>=3?estimate(hr,ar):null;
 const total=combined.length,avgGoals=avg(combined.map(m=>m.totalGoals));
 const candidates=[1.5,2.5,3.5,4.5].flatMap(line=>["OVER","UNDER"].map(direction=>{
  const over=direction==="OVER";
  const hits=combined.filter(m=>over?m.totalGoals>line:m.totalGoals<line).length;
  const successRate=total?100*hits/total:null;
  const base=total?100*wilson(hits,total):0;
  const blocked=over&&line===1.5&&home.scored!==null&&away.scored!==null&&home.scored<config.minScoring&&away.scored<config.minScoring;
  const missing=home.scored===null&&away.scored===null;
  const oneSided=(home.scored===null)!==(away.scored===null);
  const support=estimatedGoals===null?null:recentEstimate===null?estimatedGoals:0.75*estimatedGoals+0.25*recentEstimate;
  // One bounded contextual adjustment to avoid stacking overlapping scoring evidence.
  const factor=support===null?1:1+Math.max(-0.1,Math.min(0.1,(over?1:-1)*(support-line)*0.04));
  const confidence=Math.min(100,(0.75*base+0.25*(successRate??0))*factor*(evidence.fallback?0.95:1));
  const eligible=!blocked&&!missing&&total>=config.minSample&&base>=config.minWilson;
  return {oneSidedScoring:oneSided,evidenceSource:`Home: ${evidence.home.source}; away: ${evidence.away.source}`,bet:direction+" "+line,line,direction,hits,successRate,wilsonWinRate:base,confidence,eligible,mandatoryRejected:blocked,value:null,reason:blocked?"Both teams average below 1.5 goals scored":missing?"No team scoring evidence":total<config.minSample?"Insufficient unique fixtures":base<config.minWilson?"Wilson below threshold":oneSided?"Eligible; one-sided scoring evidence":evidence.fallback?"Eligible; cross-competition evidence":"Eligible"};
 }));
 const selected=candidates.filter(c=>c.eligible).sort((a,b)=>b.confidence-a.confidence)[0]||null;
 return {selected,candidates,total,avgGoals,home,away,homeVenue,awayVenue,estimatedGoals,recentEstimate};
}
