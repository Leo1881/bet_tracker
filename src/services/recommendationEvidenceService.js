export function sampleLabel(count) {
  return count === 0 ? "none" : count < 3 ? "insufficient" :
    count < 7 ? "very limited" : count < 20 ? "limited" : "standard";
}

const norm=v=>String(v??"").trim().toLowerCase();
export function marketOf(row){
 const t=norm(row.BET_TYPE),s=norm(row.BET_SELECTION);
 if(t.includes("double chance 12")||(t.includes("double chance")&&/^(12|home or away)$/.test(s)))return "Double Chance 12";
 if(t.includes("double chance"))return "Double Chance";
 if(/over|under/.test(t)||t==="over/under")return "Over/Under";
 if(t==="win"||t==="straight win"||!t)return "Straight Win";
 return null;
}
export function marketPerformance(rows,country,league,market,team=null){
 const settled=rows.filter(r=>norm(r.COUNTRY)===norm(country)&&(league==null||norm(r.LEAGUE)===norm(league))&&marketOf(r)===market&&(!team||norm(r.TEAM_INCLUDED)===norm(team))&&["win","loss"].includes(norm(r.RESULT)));
 const wins=settled.filter(r=>norm(r.RESULT)==="win").length;
 return settled.length?{wins,totalBets:settled.length,winRate:wins/settled.length}:null;
}
export function isEligibleRecommendation(r){
 return !!r&&!r.mandatoryRejected&&r.eligible!==false&&!/^(avoid|no clear)/i.test(String(r.bet||""))&&!!r.bet;
}
export function recommendationEvidence(r){
 const eligible=isEligibleRecommendation(r);
 const score=Number(r.confidence);
 const historical=r.successRate??r.winRate??r.overRate??r.underRate??null;
 return {...r,eligible,historicalSuccessRate:historical,estimatedProbability:null,modelScore:Number.isFinite(score)?score:0,rankingScore:eligible&&Number.isFinite(score)?Math.max(0,score):0,calibrationStatus:"unvalidated"};
}
// Only independently validated, versioned out-of-sample records may enter future calibration.
// No such records are currently supplied by the application.
export function validatedAdjustment(records,{market,country,league,score,modelVersion}){
 const valid=(records||[]).filter(r=>r.validated===true&&r.modelVersion===modelVersion&&!!modelVersion&&r.market===market&&Number.isFinite(r.expectedProbability)&&r.expectedProbability>=0&&r.expectedProbability<=1&&(r.outcome===0||r.outcome===1)&&Number.isFinite(r.modelScore)&&Math.floor(Math.min(99,r.modelScore)/10)===Math.floor(Math.min(99,score)/10));
 const scopes=[{name:"league",min:60,weight:1,rows:valid.filter(r=>norm(r.country)===norm(country)&&norm(r.league)===norm(league))},{name:"country",min:100,weight:0.5,rows:valid.filter(r=>norm(r.country)===norm(country))},{name:"market",min:150,weight:0.5,rows:valid}];
 const scope=scopes.find(s=>s.rows.length>=s.min);
 if(!scope)return {multiplier:1,estimatedProbability:null,reject:false};
 const n=scope.rows.length,actual=scope.rows.reduce((s,r)=>s+r.outcome,0)/n,expected=scope.rows.reduce((s,r)=>s+r.expectedProbability,0)/n;
 return {multiplier:1+Math.max(-0.1,Math.min(0.1,(actual-expected)*0.5*scope.weight)),estimatedProbability:actual,reject:actual+1.96*Math.sqrt(Math.max(actual*(1-actual),0.25/n)/n)<expected-0.15,scope:scope.name,total:n};
}
