import { assessStandings } from "./standingsService";
// Provisional weights, not calibrated probabilities.
export function assessOpponentStrength(bet, side, form = {}) {
  const prefix = side === "home" ? "HOME" : "AWAY";
  const size = Number(bet.TOTAL_TEAMS_IN_LEAGUE);
  const pos = Number(bet[prefix+"_TEAM_POSITION_NUMBER"]);
  const games = Number(bet[prefix+"_TEAM_GAMES_PLAYED"]);
  const table = assessStandings(bet);
  let multiplier = 1;
  const notes = [];
  if (Number.isInteger(size) && size >= 2 && Number.isInteger(pos) && pos >= 1 && pos <= size && Number.isInteger(games) && games > 0) {
    const relative = (pos-1)/(size-1);
    const maturity = Math.min(1,games/10);
    const rankImpact = (relative-0.5)*0.16*maturity;
    // Points separation corroborates the rank signal; never independently doubles it.
    const corroboration = table.strong && ((table.favored===side && relative<0.5)||(table.favored!==side && relative>0.5)) ? 1 : 0.5;
    multiplier *= 1+rankImpact*corroboration;
    notes.push("position "+pos+"/"+size+", "+games+" games");
    if(table.strong) notes.push(table.reason);
  }
  const slots = (form.sequence || []).slice(0,5);
  let weighted=0, weights=0, count=0;
  slots.forEach((raw,i)=>{const r=String(raw??"").trim().toUpperCase();if(["W","D","L"].includes(r)){const w=1-i*0.1;weighted+=w*(r==="W"?1:r==="D"?0.5:0);weights+=w;count++;}});
  if(!count){const {wins=0,draws=0,losses=0}=form;count=wins+draws+losses;weights=count;weighted=wins+0.5*draws;}
  if(count>=3 && weights>0){
    const score=weighted/weights;
    multiplier*=score<0.3?1.06:score<0.4?1.03:score>0.7?0.94:score>0.6?0.97:1;
    notes.push("recent form score "+Math.round(score*100)+"%");
  }
  return {multiplier:Math.max(0.85,Math.min(1.15,multiplier)),description:notes.length?" (Opponent: "+notes.join("; ")+")":""};
}
