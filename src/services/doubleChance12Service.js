import {fixtureEvidence} from "./teamEvidenceService";
import { assessStandings } from "./standingsService";
const norm=v=>String(v??"").trim().toLowerCase().replace(/\s+/g," ");
export const dc12Defaults={minSample:7,maxDrawRate:0.2};
const stats=rows=>({total:rows.length,draws:rows.filter(m=>m.outcome==="D").length,rate:rows.length?rows.filter(m=>m.outcome==="D").length/rows.length:null});
export function evaluateDoubleChance12(matches,bet,form,wilson,config=dc12Defaults){
 const league=matches.filter(m=>norm(m.COUNTRY)===norm(bet.COUNTRY)&&norm(m.LEAGUE)===norm(bet.LEAGUE));
 const evidence=fixtureEvidence(matches,bet,config.minSample);
 const home=evidence.home.rows,away=evidence.away.rows,combined=evidence.combined;
 const venue=combined.filter(m=>norm(m.HOME_TEAM)===norm(bet.HOME_TEAM)||norm(m.AWAY_TEAM)===norm(bet.AWAY_TEAM));
 const source=combined.length>=config.minSample?(evidence.fallback?"cross-competition team fixtures":"team fixtures"):"selected league fixtures";
 const sample=stats(source!=="selected league fixtures"?combined:league);
 const homeStats=stats(home),awayStats=stats(away),venueStats=stats(venue);
 const base=sample.total?100*wilson(sample.total-sample.draws,sample.total):0;
 const recent=side=>{
  const seq=form?.[side+"FormSlots"]||form?.[side+"Sequence"]||[];
  let n=0,w=0,d=0;
  seq.slice(0,5).forEach((raw,i)=>{const r=norm(raw);if(["w","d","l"].includes(r)){n++;w+=1-i*0.1;if(r==="d")d+=1-i*0.1;}});
  if(!n){n=(form?.[side+"Wins"]||0)+(form?.[side+"Draws"]||0)+(form?.[side+"Losses"]||0);w=n;d=form?.[side+"Draws"]||0;}
  return n>=3?d/w:null;
 };
 const recentRates=[recent("home"),recent("away")].filter(v=>v!==null);
 const recentRate=recentRates.length?recentRates.reduce((a,b)=>a+b,0)/recentRates.length:null;
 const odds=[bet.ODDS1,bet.ODDSX,bet.ODDS2].map(Number);
 const impliedDraw=odds.every(p=>Number.isFinite(p)&&p>1)?(1/odds[1])/odds.reduce((s,p)=>s+1/p,0):null;
 const standings=assessStandings(bet);
 // Historical individual/venue signals overlap the base sample: use one conservative adjustment, not stacked boosts.
 const signals=[homeStats,awayStats,venueStats].filter(s=>s.total>=config.minSample).map(s=>s.rate);
 if(recentRate!==null)signals.push(recentRate);
 if(impliedDraw!==null)signals.push(impliedDraw);
 const excess=sample.rate===null?0:Math.max(0,...signals.map(r=>r-sample.rate));
 const confidence=Math.max(0,(0.75*base+0.25*(sample.total?100*(sample.total-sample.draws)/sample.total:0))*(1-Math.min(0.15,excess*0.5))*(evidence.fallback&&source!=="selected league fixtures"?0.95:1));
 const eligible=sample.total>=config.minSample&&sample.rate<config.maxDrawRate;
 return {eligible,confidence:eligible?confidence:0,base,sample,source,homeStats,awayStats,venueStats,recentRate,impliedDraw,standings:standings.reason,reason:sample.total<config.minSample?"Insufficient unique score data":!eligible?"Historical draw rate meets or exceeds rejection threshold":"Historical draw rate below threshold"};
}
