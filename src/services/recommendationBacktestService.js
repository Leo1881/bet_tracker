import {buildHistoricalMatchHistory} from "./historicalMatchService";
import {scoringDate} from "./overUnderService";
const date=m=>scoringDate(m.DATE,m.BET_ID);
const norm=v=>String(v??"").trim().toLowerCase().replace(/\s+/g," ");
function outcome(p,m){
 const label=norm(p?.recommendation?.bet),h=norm(m.HOME_TEAM),a=norm(m.AWAY_TEAM);
 if(p?.type==="Straight Win"&&[h,a].includes(label))return {key:"SW",correct:m.outcome===(label===h?"H":"A")};
 if(p?.type==="Double Chance"&&[h+" or draw",a+" or draw"].includes(label))return {key:label===h+" or draw"?"1X":"X2",correct:m.outcome==="D"||m.outcome===(label===h+" or draw"?"H":"A")};
 if(p?.type==="Double Chance 12"&&label==="home or away")return {key:"12",correct:m.outcome!=="D"};
 const t=label.match(/^(over|under) (\d+\.5)$/);
 if(p?.type==="Over/Under"&&t)return {key:label,correct:t[1]==="over"?m.totalGoals>Number(t[2]):m.totalGoals<Number(t[2])};
 return {key:null,correct:null};
}
function summary(events){
 const scored=events.filter(e=>typeof e.correct==="boolean"),n=scored.length,hits=scored.filter(e=>e.correct).length,p=n?hits/n:null,z=1.96;
 const center=n?(p+z*z/(2*n))/(1+z*z/n):null;
 const margin=n?z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/(1+z*z/n):null;
 return {fixtures:events.length,selected:n,coverage:events.length?n/events.length:null,accuracy:p,hits,sampleSize:n,wilson95:n?[Math.max(0,center-margin),Math.min(1,center+margin)]:null};
}
const band=(score,width)=>typeof score==="number"&&Number.isFinite(score)&&score>=0&&score<=100?String(Math.floor(Math.min(99.999,score)/width)*width):"Unknown";
function group(events,key){const groups=new Map();for(const e of events){const k=key(e);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(e);}return Object.fromEntries([...groups].map(([k,v])=>[k,summary(v)]));}
export function replayRecommendations(rows,predict,{modelVersion,holdoutStart}={}){
 if(!modelVersion||!/^\d{4}-\d{2}-\d{2}$/.test(holdoutStart??"")||scoringDate(holdoutStart)!==holdoutStart)throw Error("Model version and ISO holdout date required");
 const {matches}=buildHistoricalMatchHistory(rows);
 const dated=matches.filter(m=>date(m)).sort((a,b)=>date(a).localeCompare(date(b)));
 const candidateEvents=[],events=[];
 let day=null,prior=[],sameDay=[],explicitCandidateFixtures=0;
 for(const m of dated){
  const d=date(m);
  if(d!==day){prior=prior.concat(sameDay);sameDay=[];day=d;}
  const fixture={DATE:d,COUNTRY:m.COUNTRY,LEAGUE:m.LEAGUE,HOME_TEAM:m.HOME_TEAM,AWAY_TEAM:m.AWAY_TEAM};
  const prediction=predict(prior.map(p=>({...p})),fixture);
  const explicit=Array.isArray(prediction?.candidates)||Array.isArray(prediction?.ranked);
  const pick=explicit?(prediction.selected??prediction.best??null):prediction;
  const candidates=explicit?(prediction.candidates??prediction.ranked):pick?[pick]:[];
  if(explicit)explicitCandidateFixtures++;
  const event=p=>{const r=p?.recommendation,o=outcome(p,m);return {fixtureKey:m.fixtureKey,date:d,modelVersion,holdout:d>=holdoutStart,market:p?.type??null,marketKey:o.key,score:r?.modelScore??r?.confidence??null,risk:p?.riskLevel??null,marketEligible:r?.eligible??null,stakeEligible:p?.stakeEligible??null,correct:o.correct};};
  const selected=event(pick);if(!pick?.stakeEligible)selected.correct=null;
  events.push(selected);
  for(const p of candidates)candidateEvents.push(event(p));
  sameDay.push(m);
 }
 const holdout=events.filter(e=>e.holdout),ch=candidateEvents.filter(e=>e.holdout);
 return {events,candidateEvents,excludedDates:matches.length-dated.length,development:summary(events.filter(e=>!e.holdout)),holdout:summary(holdout),byMarket:group(holdout,e=>e.market||"None"),byRisk:group(holdout,e=>e.risk||"Unknown"),byScore:group(holdout,e=>band(e.score,10)),candidateHoldout:summary(ch),candidateByMarket:group(ch,e=>e.marketKey||"Unknown"),candidateByMarketScore:group(ch,e=>(e.marketKey||"Unknown")+":"+band(e.score,5)),candidateByEligibility:group(ch,e=>String(e.stakeEligible)),inputAvailability:{historicalResults:true,originalOdds:false,originalStandings:false,originalForm:false,explicitCandidateFixtures,fixtureCount:dated.length,scope:"Historical-only replay; candidate coverage depends on predictor; correlated candidates and selected historical fixtures limit inference."}};
}
