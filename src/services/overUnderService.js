import {normalizeFixtureDate as scoringDate} from "../utils/fixtureDate";
import {fixtureCoverage, fixtureEvidence} from "./teamEvidenceService";

export {normalizeFixtureDate as scoringDate} from "../utils/fixtureDate";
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
 const targetDate=scoringDate(bet.DATE,bet.BET_ID);
 const isPrior=m=>{const date=scoringDate(m.DATE,m.BET_ID);return Boolean(date&&targetDate&&date<targetDate);};
 const recent=(rows,team)=>scoringStats(rows.filter(m=>isPrior(m)).sort((x,y)=>scoringDate(y.DATE,y.BET_ID).localeCompare(scoringDate(x.DATE,x.BET_ID))).slice(0,5),team);
 const hr=recent(h,bet.HOME_TEAM),ar=recent(a,bet.AWAY_TEAM);
 const recentEstimate=hr.total>=3&&ar.total>=3?estimate(hr,ar):null;
 const total=combined.length,avgGoals=avg(combined.map(m=>m.totalGoals));
 const leagueRows=matches.filter(m=>norm(m.COUNTRY)===norm(bet.COUNTRY)&&norm(m.LEAGUE)===norm(bet.LEAGUE)&&!combined.includes(m)&&isPrior(m));
 const coverage=fixtureCoverage(h,a);
 const candidates=[1.5,2.5,3.5,4.5].flatMap(line=>["OVER","UNDER"].map(direction=>{
  const over=direction==="OVER";
  const hits=combined.filter(m=>over?m.totalGoals>line:m.totalGoals<line).length;
  const successRate=total?100*hits/total:null;
  const base=total?100*wilson(hits,total):0;
  const blocked=over&&line===1.5&&home.scored!==null&&away.scored!==null&&home.scored<config.minScoring&&away.scored<config.minScoring;
  const missing=home.scored===null&&away.scored===null;
  const oneSided=(home.scored===null)!==(away.scored===null);
  const historical=0.75*base+0.25*(successRate??0);
  // Bounded directional support, not a probability or expected-goals model.
  const directional=estimate=>estimate===null?null:Math.max(0,Math.min(100,50+25*(over?1:-1)*(estimate-line)));
  const scoring=directional(estimatedGoals),recentScoring=directional(recentEstimate);
  const leagueScore=leagueRows.length>=20?100*leagueRows.filter(m=>over?m.totalGoals>line:m.totalGoals<line).length/leagueRows.length:null;
  const components={historical:total?historical:null,scoring,recentScoring,leagueScore};
  const effectiveWeights={historical:total?0.65+(scoring===null?0.20:0)+(recentScoring===null?0.10:0)+(leagueScore===null?0.05:0):0,scoring:scoring===null?0:0.20,recentScoring:recentScoring===null?0:0.10,leagueScore:leagueScore===null?0:0.05};
  const unavailableReasons={historical:total?null:"No unique historical fixtures",scoring:scoring===null?"Both teams require scoring evidence":null,recentScoring:recentScoring===null?(!targetDate?"Fixture date invalid or ambiguous":"At least three prior dated fixtures per team required"):null,leagueScore:leagueScore===null?(!targetDate?"Fixture date invalid or ambiguous":"At least twenty independent prior league fixtures required"):null};
  // Correlated historical components are not independent observations.
  // Missing contextual components retain the historical baseline.
  const confidence=Math.min(100,(0.65*historical+0.20*(scoring??historical)+0.10*(recentScoring??historical)+0.05*(leagueScore??historical))*(evidence.fallback?0.95:1));
  // Keep the full evidence for analysis. Only the v4 replay can select Under.
  const analysisOnly = direction === "UNDER" && !config.includeUnder;
  const marketReasons = [
    ...(analysisOnly ? [{id:"under-analysis-only", reason:"Under markets are for analysis only"}] : []),
    ...(blocked ? [{id: "over-15-scoring", reason: "Both teams average below 1.5 goals scored"}] : []),
    ...(missing ? [{id: "missing-team-history", reason: "No team scoring evidence"}] :
      total < config.minSample ? [{id: "historical-minimum", reason: `Requires at least ${config.minSample} unique fixtures`}] : []),
    ...(total > 0 && base < config.minWilson ? [{id: "wilson-minimum", reason: `Historical Wilson lower bound is below ${config.minWilson}%`}] : []),
  ];
  const eligible=marketReasons.length===0;
  return {components,effectiveWeights,unavailableReasons,coverage,marketReasons,scoringSamples:{home:home.total,away:away.total,recentHome:hr.total,recentAway:ar.total},fallbackMultiplier:evidence.fallback?0.95:1,leagueSample:leagueRows.length,oneSidedScoring:oneSided,evidenceSource:`Home: ${evidence.home.source}; away: ${evidence.away.source}`,bet:direction+" "+line,line,direction,hits,successRate,wilsonWinRate:total?base:null,confidence,eligible,mandatoryRejected:blocked,value:null,reason:marketReasons.map(item => item.reason).join(". ") || "Eligible"};
 }));
 const selected=candidates.filter(c=>c.eligible).sort((a,b)=>b.confidence-a.confidence)[0]||null;
 return {selected,candidates,total,avgGoals,home,away,homeVenue,awayVenue,estimatedGoals,recentEstimate};
}
