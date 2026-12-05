import {buildHistoricalMatchHistory} from "./historicalMatchService";
const date=v=>{const s=String(v??"").trim();if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return null;const d=new Date(s+"T00:00:00Z");return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s?s:null;};
export function replayRecommendations(rows,predict,{modelVersion,holdoutStart}={}){
 if(!modelVersion||!date(holdoutStart))throw Error("Model version and ISO holdout date required");
 const {matches}=buildHistoricalMatchHistory(rows);
 const dated=matches.filter(m=>date(m.DATE)).sort((a,b)=>date(a.DATE).localeCompare(date(b.DATE)));
 const events=dated.map(m=>{
  const prior=dated.filter(p=>date(p.DATE)<date(m.DATE));
  // Never expose current score, future rows, or reconstructed standings to predictor.
  const fixture={DATE:m.DATE,COUNTRY:m.COUNTRY,LEAGUE:m.LEAGUE,HOME_TEAM:m.HOME_TEAM,AWAY_TEAM:m.AWAY_TEAM};
  const pick=predict(prior,fixture);
  const r=pick?.recommendation;
  let correct=null;
  if(pick?.stakeEligible&&r){
   const label=String(r.bet);
   if(pick.type==="Straight Win")correct=m.outcome==="H"?label===m.HOME_TEAM:m.outcome==="A"?label===m.AWAY_TEAM:false;
   if(pick.type==="Double Chance")correct=m.outcome==="D"||(m.outcome==="H"?label===m.HOME_TEAM+" or Draw":label===m.AWAY_TEAM+" or Draw");
   if(pick.type==="Double Chance 12")correct=m.outcome!=="D";
   if(pick.type==="Over/Under"){const p=label.match(/^(OVER|UNDER) (\d+\.5)$/);if(p)correct=p[1]==="OVER"?m.totalGoals>Number(p[2]):m.totalGoals<Number(p[2]);}
  }
  return {fixtureKey:m.fixtureKey,date:m.DATE,modelVersion,holdout:date(m.DATE)>=holdoutStart,market:pick?.type??null,score:r?.modelScore??r?.confidence??null,risk:pick?.riskLevel??null,correct};
 });
 const summarize=e=>{const scored=e.filter(x=>x.correct!==null);return {fixtures:e.length,selected:scored.length,coverage:e.length?scored.length/e.length:null,accuracy:scored.length?scored.filter(x=>x.correct).length/scored.length:null};};
 const holdout=events.filter(e=>e.holdout);
 const group=key=>Object.fromEntries([...new Set(holdout.map(key))].map(k=>[k,summarize(holdout.filter(e=>key(e)===k))]));
 return {events,excludedDates:matches.length-dated.length,development:summarize(events.filter(e=>!e.holdout)),holdout:summarize(holdout),byMarket:group(e=>e.market||"None"),byRisk:group(e=>e.risk||"Unknown"),byScore:group(e=>e.score===null?"Unknown":String(Math.floor(Math.min(99,e.score)/10)*10))};
}
