import {isTicketReady} from "./finalSelectionService";
export const BEST_TICKET_MIN=8,BEST_TICKET_MAX=12,BEST_TICKET_MIN_CONFIDENCE=70,BEST_TICKET_MAX_PER_LEAGUE=2;
export function bestTicketGameKey(r){return [r.match,r.country,r.league,r.date].map(v=>String(v??"").trim().toLowerCase()).join("|");}
export function buildBestTicket(recommendations,{maxSize=BEST_TICKET_MAX}={}){
 const seen=new Set(),leagues=new Map(),selected=[];
 for(const r of [...(recommendations||[])].filter(r=>isTicketReady(r.bestBet)).sort((a,b)=>b.bestBet.adjustedScore-a.bestBet.adjustedScore)){
  if(selected.length>=maxSize)break;
  const k=bestTicketGameKey(r),l=[r.country,r.league].map(v=>String(v??"").toLowerCase()).join("|");
  if(seen.has(k)||(leagues.get(l)||0)>=BEST_TICKET_MAX_PER_LEAGUE)continue;
  seen.add(k);leagues.set(l,(leagues.get(l)||0)+1);selected.push(r);
 }
 return selected;
}
