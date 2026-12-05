import { opponentHistorySupport } from "./straightWinHistoryService";
import {teamEvidence,preferredTeamSample} from "./teamEvidenceService";
import { assessStandings } from "./standingsService";
import { assessOpponentStrength } from "./opponentStrengthService";
const norm = v => String(v ?? "").trim().toLowerCase().replace(/\s+/g," ");
export function getUnbeatenHistory(matches, team, country, league, side) {
  const name=norm(team);
  const evidence=teamEvidence(matches,team,country,league,preferredTeamSample,side);
  const selected=evidence.rows;
  const unbeaten=selected.filter(m=>m.outcome==="D"||(m.outcome==="H"&&norm(m.HOME_TEAM)===name)||(m.outcome==="A"&&norm(m.AWAY_TEAM)===name)).length;
  return {unbeaten,total:selected.length,evidenceSource:evidence.source,venueSpecific:evidence.source==="competition venue"};
}
export function evaluateDoubleChance(matches, bet, form, wilson) {
  const table=assessStandings(bet);
  const prices=[bet.ODDS1,bet.ODDSX,bet.ODDS2].map(Number);
  const implied=prices.every(p=>Number.isFinite(p)&&p>1)?prices.map(p=>(1/p)/prices.reduce((sum,q)=>sum+1/q,0)):null;
  const formFor=side=>({sequence:form?.[side+"FormSlots"]||form?.[side+"Sequence"]||[],wins:form?.[side+"Wins"]||0,draws:form?.[side+"Draws"]||0,losses:form?.[side+"Losses"]||0});
  const candidates=["home","away"].map(side=>{
    const team=bet[side==="home"?"HOME_TEAM":"AWAY_TEAM"];
    const history=getUnbeatenHistory(matches,team,bet.COUNTRY,bet.LEAGUE,side);
    const rate=history.total?100*history.unbeaten/history.total:0;
    const base=history.total?100*wilson(history.unbeaten,history.total):0;
    const f=formFor(side);
    let sum=0,weights=0,count=0;
    f.sequence.slice(0,5).forEach((raw,i)=>{const r=norm(raw);if(["w","d","l"].includes(r)){const w=1-i*0.1;sum+=r==="l"?0:w;weights+=w;count++;}});
    if(!count){count=f.wins+f.draws+f.losses;weights=count;sum=f.wins+f.draws;}
    const recent=count>=3?sum/weights:null;
    const formFactor=recent===null?1:0.9+0.2*recent;
    const opponent=assessOpponentStrength(bet,side==="home"?"away":"home",formFor(side==="home"?"away":"home"));
    // Standings already inform opponent strength; no second table multiplier.
    const historical=opponentHistorySupport(matches,team,bet[side==="home"?"AWAY_TEAM":"HOME_TEAM"],bet.COUNTRY,bet.LEAGUE,side,"DC",0.75*base+0.25*rate,wilson);
    const confidence=Math.min(100,historical.score*formFactor*opponent.multiplier*(teamEvidence(matches,team,bet.COUNTRY,bet.LEAGUE,preferredTeamSample,side).fallback?0.95:1));
    const marketSupport=implied?100*(implied[side==="home"?0:2]+implied[1]):null;
    // Supporting 1X2 odds are a bounded ranking nudge, not actual DC prices.
    const rank=confidence+(marketSupport===null?0:(marketSupport-50)*0.04);
    return {side,team,...history,rate,base,confidence,rank,recent,marketSupport,eligible:history.total>=3,reason:opponent.description+historical.note};
  });
  const eligible=candidates.filter(c=>c.eligible).sort((a,b)=>b.rank-a.rank);
  // Provisional separation requirement; no forced side on close evidence.
  const selected=eligible.length && (eligible.length===1||eligible[0].rank-eligible[1].rank>=3)?eligible[0]:null;
  return {selected,candidates,standings:table.reason};
}
