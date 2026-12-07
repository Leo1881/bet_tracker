// LAST_5 is newest, LAST_1 oldest. Missing slots retain their age.
export function analyzeRecentForm(sequence = [], aggregate = {}) {
  const slots = sequence.slice(0,5).map(r => typeof r === "string" ? r.trim().toUpperCase() : "");
  const valid = r => ["W","D","L"].includes(r);
  const score = r => r === "W" ? 1 : r === "D" ? 0.5 : 0;
  const known = slots.filter(valid);
  let multiplier = 1, momentum = "neutral", trend = "neutral", streak = 0;
  if (known.length) {
    let weighted = 0, weight = 0;
    slots.forEach((r,i) => { if(valid(r)) { const w = 1-i*0.1; weighted += score(r)*w; weight += w; } });
    multiplier = 0.9 + 0.4*weighted/weight;
    const recent = slots.slice(0,3);
    if (recent.filter(r=>r==="W").length >= 2 && !recent.includes("L")) { momentum="improving"; multiplier*=1.06; }
    else if (recent.filter(r=>r==="L").length >= 2 && !recent.includes("W")) { momentum="declining"; multiplier*=0.9; }
    const split = Math.floor(slots.length/2);
    const newer = slots.slice(0,split).filter(valid), older = slots.slice(split).filter(valid);
    if (newer.length >= 2 && older.length >= 2) {
      const avg = a => a.reduce((sum,r)=>sum+score(r),0)/a.length;
      const delta = avg(newer)-avg(older);
      if(delta>0.2) {trend="improving"; multiplier*=1.04;}
      else if(delta< -0.2) {trend="declining"; multiplier*=0.94;}
    }
    if(valid(slots[0])) { for(const r of slots) { if(r!==slots[0]) break; streak++; } }
    if(streak>=2 && slots[0]==="W") multiplier*=1.02;
    else if(streak>=2 && slots[0]==="L") multiplier*=0.98;
  } else {
    const {wins=0,draws=0,losses=0}=aggregate;
    const total=wins+draws+losses;
    if(total>0) {
      multiplier=0.9+0.4*(wins+0.5*draws)/total;
      if(wins>=3 && losses<=1) multiplier*=1.05;
      else if(losses>=3 && wins<=1) multiplier*=0.92;
    }
  }
  return {multiplier:Math.max(0.8,Math.min(1.2,multiplier)),momentum,trend,streak};
}

 // Independent contextual components; scores are heuristic, not probabilities.
export function contextualScore(historical, bet, form={}, side, market, table, sample=7) {
 const dc=market==="DC";
 const baseWeights=dc?[0.55,0.30,0.15]:[0.65,0.20,0.15];
 const read=(s,opponent)=>{
   const slots=(form[s+"FormSlots"]||form[s+"Sequence"]||[]).slice(0,5);
   const hit=r=>opponent?(r==="L"||(dc&&r==="D")):(r==="W"||(dc&&r==="D"));
   let n=0,sum=0,w=0;
   slots.forEach((v,i)=>{const r=String(v).trim().toUpperCase();if(["W","D","L"].includes(r)){n++;w+=1-i*0.1;sum+=hit(r)?1-i*0.1:0;}});
   if(n===0){const a=["W","D","L"].map((r,i)=>[r,Number(form[s+["Wins","Draws","Losses"][i]]??0)]);if(a.every(([,v])=>Number.isInteger(v)&&v>=0)){n=a.reduce((x,[,v])=>x+v,0);w=n;sum=a.reduce((x,[r,v])=>x+(hit(r)?v:0),0);}}
   return n>=3?100*sum/w:null;
 };
 const own=read(side,false),opp=read(side==="home"?"away":"home",true);
 const recent=form.formSource==="previous_season"||own===null?null:opp===null?own:0.8*own+0.2*opp;
 const direction=side==="home"?1:-1;
 const standings=Number.isFinite(table?.conservativeGap)?50+50*table.maturity*table.direction*direction*(0.5*table.relativeGap+0.5*Math.max(0,Math.min(1,table.conservativeGap/1.5))):null;
 const n=Number.isFinite(sample)?Math.max(0,sample):0;
 const historyState=historical===null||n===0?"missing":n<7?"limited":"available";
 const reliability=Math.min(1,n/7);
 const released=baseWeights[0]*(1-reliability);
 // Transfer weight only to available current context, not to an unknown component.
 const contextWeight=(recent===null?0:baseWeights[1])+(standings===null?0:baseWeights[2]);
 const weights=[baseWeights[0]*reliability,baseWeights[1],baseWeights[2]];
 if(contextWeight){if(recent!==null)weights[1]+=released*baseWeights[1]/contextWeight;if(standings!==null)weights[2]+=released*baseWeights[2]/contextWeight;}
 else weights[0]+=released;
 const parts=[historical,recent,standings];
 const effectiveWeights = [...weights];
 if (recent === null) { effectiveWeights[0] += effectiveWeights[1]; effectiveWeights[1] = 0; }
 if (standings === null) { effectiveWeights[0] += effectiveWeights[2]; effectiveWeights[2] = 0; }
 if (historical === null) effectiveWeights[0] = 0;
 const score=parts.reduce((sum,v,i)=>sum+effectiveWeights[i]*(v??0),0);
 return {score,parts,weights,effectiveWeights,historyState,note:" Independent scores: history "+(historical?.toFixed(1)??"unavailable")+", form "+(recent?.toFixed(1)??"unavailable")+", standings "+(standings?.toFixed(1)??"unavailable")+". History evidence: "+historyState+" ("+n+" fixtures); weights "+effectiveWeights.map(w=>(100*w).toFixed(1)).join("/")+"%."};
}
