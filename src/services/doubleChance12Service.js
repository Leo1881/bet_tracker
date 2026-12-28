import {fixtureCoverage, fixtureEvidence} from "./teamEvidenceService";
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
  return {count:n, rate:n>=3?d/w:null};
 };
 const recentSamples=[recent("home"),recent("away")];
 const recentRates=recentSamples.map(item=>item.rate).filter(v=>v!==null);
 const recentRate=recentRates.length?recentRates.reduce((a,b)=>a+b,0)/recentRates.length:null;
 const odds=[bet.ODDS1,bet.ODDSX,bet.ODDS2].map(Number);
 const impliedDraw=odds.every(p=>Number.isFinite(p)&&p>1)?(1/odds[1])/odds.reduce((s,p)=>s+1/p,0):null;
 const standings=assessStandings(bet);
 // Historical individual/venue signals overlap the base sample: use one conservative adjustment, not stacked boosts.
 const signals=[["Home historical draw rate",homeStats],["Away historical draw rate",awayStats],["Venue historical draw rate",venueStats]].filter(([,s])=>s.total>=config.minSample).map(([name,s])=>({name,rate:s.rate}));
 if(recentRate!==null)signals.push({name:"Recent form draw rate",rate:recentRate});
 if(impliedDraw!==null)signals.push({name:"Odds-implied draw rate",rate:impliedDraw});
 const excess=sample.rate===null?0:Math.max(0,...signals.map(s=>s.rate-sample.rate));
 const penalty=Math.min(0.15,excess*0.5);
 const beforePenalty=0.75*base+0.25*(sample.total?100*(sample.total-sample.draws)/sample.total:0);
 const fallbackMultiplier=evidence.fallback&&source!=="selected league fixtures"?0.95:1;
 const confidence=Math.max(0,beforePenalty*(1-penalty)*fallbackMultiplier);
 const composition={...fixtureCoverage(home,away),leagueFallback:source==="selected league fixtures"};
 const dominant=excess>0?signals.filter(s=>Math.abs(s.rate-sample.rate-excess)<1e-10).map(s=>s.name):[];
 const historicalIndicator = (name, data) => ({
  name, rate:data.rate, sample:data.total,
  exclusion:data.total<config.minSample ? `Requires at least ${config.minSample} fixtures` : null,
 });
 const indicators=[
  {name:"Combined historical draw rate", rate:sample.rate, sample:sample.total,
   role:composition.leagueFallback ? "Baseline from league fallback" : "Baseline from unique team fixtures"},
  historicalIndicator("Home historical draw rate",homeStats),
  historicalIndicator("Away historical draw rate",awayStats),
  historicalIndicator("Venue historical draw rate",venueStats),
  {name:"Recent form draw rate", rate:recentRate,
   sample:recentSamples.map((item,i)=>`${i===0?"home":"away"} ${item.count}${item.rate===null?" (excluded)":""}`).join(", "),
   exclusion:recentRate===null ? "Requires at least three results for a team" : null},
  {name:"Odds-implied draw rate", rate:impliedDraw,
   exclusion:impliedDraw===null ? "Requires valid home, draw and away odds" : null},
 ].map(indicator=>({
  ...indicator,
  qualifies:signals.some(signal=>signal.name===indicator.name),
  dominant:dominant.includes(indicator.name),
 }));
 const adjustment={signals,indicators,dominant,penalty,beforePenalty,afterDrawPenalty:beforePenalty*(1-penalty),afterPenalty:confidence,fallbackMultiplier};
 const impliedBlocked = Number.isFinite(config.maxImpliedDraw) && impliedDraw !== null && impliedDraw >= config.maxImpliedDraw;
 const impliedReason = `Bookmaker-implied draw probability must be below ${100*config.maxImpliedDraw}% for 12`;
 const eligible=sample.total>=config.minSample&&sample.rate<config.maxDrawRate&&!impliedBlocked;
 const marketReasons=[
  ...(impliedBlocked ? [{id:"implied-draw",reason:impliedReason}] : []),
  ...(sample.total<config.minSample ? [{id:"historical-minimum",reason:`Requires at least ${config.minSample} unique fixtures`}] : []),
  ...(sample.rate!==null&&sample.rate>=config.maxDrawRate ? [{id:"draw-rate",reason:`Historical draw rate must be below ${100*config.maxDrawRate}%`}] : []),
 ];
 return {eligible,confidence:eligible?confidence:0,base,sample,source,composition,adjustment,homeStats,awayStats,venueStats,recentRate,impliedDraw,standings:standings.reason,marketReasons,reason:impliedBlocked?impliedReason:sample.total<config.minSample?"Insufficient unique score data":!eligible?"Historical draw rate meets or exceeds rejection threshold":"Historical draw rate below threshold"};
}
