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
