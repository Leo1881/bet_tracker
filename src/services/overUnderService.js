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
// Full dates take precedence; short dates require a valid booking ID anchor.
export function scoringDate(value,betId){
 const short=String(value??"").trim().match(/^(\d{1,2})-([a-z]{3})$/i);
 if(short){
  const anchor=String(betId??"").match(/^(\d{4}\/\d{2}\/\d{2})\s*-\s*\d+$/);
  const booked=anchor?scoringDate(anchor[1]):null;
  const month=["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"].indexOf(short[2].toLowerCase())+1;
  if(!booked||!month)return null;
  let year=Number(booked.slice(0,4));
  const bookedMonth=Number(booked.slice(5,7));
  if(bookedMonth===12&&month===1)year++;
  if(bookedMonth===1&&month===12)year--;
  return scoringDate(`${year}-${month}-${short[1]}`);
 }
 const m=String(value??"").trim().match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?)?$/);
 if(!m)return null;
 const iso=m[1]+"-"+m[2].padStart(2,"0")+"-"+m[3].padStart(2,"0");
 const d=new Date(iso+"T00:00:00Z");
 return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===iso?iso:null;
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
  const effectiveWeights={historical:0.65+(scoring===null?0.20:0)+(recentScoring===null?0.10:0)+(leagueScore===null?0.05:0),scoring:scoring===null?0:0.20,recentScoring:recentScoring===null?0:0.10,leagueScore:leagueScore===null?0:0.05};
  const unavailableReasons={historical:total?null:"No unique historical fixtures",scoring:scoring===null?"Both teams require scoring evidence":null,recentScoring:recentScoring===null?(!targetDate?"Fixture date invalid or ambiguous":"At least three prior dated fixtures per team required"):null,leagueScore:leagueScore===null?"At least twenty independent prior league fixtures required":null};
  // Correlated historical components are not independent observations.
  // Missing contextual components retain the historical baseline.
  const confidence=Math.min(100,(0.65*historical+0.20*(scoring??historical)+0.10*(recentScoring??historical)+0.05*(leagueScore??historical))*(evidence.fallback?0.95:1));
  const detail="; scores: "+Object.entries(components).map(([k,v])=>k+" "+(v===null?"unavailable":v.toFixed(1))).join(", ");
  const eligible=!blocked&&!missing&&total>=config.minSample&&base>=config.minWilson;
  return {components,effectiveWeights,unavailableReasons,scoringSamples:{home:home.total,away:away.total,recentHome:hr.total,recentAway:ar.total},fallbackMultiplier:evidence.fallback?0.95:1,leagueSample:leagueRows.length,oneSidedScoring:oneSided,evidenceSource:`Home: ${evidence.home.source}; away: ${evidence.away.source}`,bet:direction+" "+line,line,direction,hits,successRate,wilsonWinRate:total?base:null,confidence,eligible,mandatoryRejected:blocked,value:null,reason:(blocked?"Both teams average below 1.5 goals scored":missing?"No team scoring evidence":total<config.minSample?"Insufficient unique fixtures":base<config.minWilson?"Wilson below threshold":oneSided?"Eligible; one-sided scoring evidence":evidence.fallback?"Eligible; cross-competition evidence":"Eligible")+detail};
 }));
 const selected=candidates.filter(c=>c.eligible).sort((a,b)=>b.confidence-a.confidence)[0]||null;
 return {selected,candidates,total,avgGoals,home,away,homeVenue,awayVenue,estimatedGoals,recentEstimate};
}
