import {recommendationEvidence} from "./recommendationEvidenceService";
import {assessStandings} from "./standingsService";
export const selectionDefaults={minScore:70,shortOdds:1.4,longOdds:1.7,maturityGames:10};
const norm=v=>String(v??"").trim().toLowerCase();
const validOdds=v=>Number.isFinite(Number(v))&&Number(v)>1?Number(v):null;
export function assessCandidate(option,bet,form={},blacklisted=false,config=selectionDefaults){
 const r=recommendationEvidence(option.recommendation), reasons=[], warnings=[];
 const side=option.teamForBet&&norm(option.teamForBet)===norm(bet.HOME_TEAM)?"home":option.teamForBet&&norm(option.teamForBet)===norm(bet.AWAY_TEAM)?"away":null;
 const price=side?validOdds(bet[side==="home"?"ODDS1":"ODDS2"]):null;
 const games=[bet.HOME_TEAM_GAMES_PLAYED,bet.AWAY_TEAM_GAMES_PLAYED].map(v=>v==null||String(v).trim()===""||!/^\d+$/.test(String(v).trim())?null:Number(v));
 const known=games.filter(v=>v!==null);
 const maturity=known.length?Math.min(1,Math.min(...known)/config.maturityGames):null;
 const sample=r.totalBets??r.totalGames??0;
 const goals=option.type==="Over/Under";
 const cup=/\b(cup|pokal|copa|coppa|coupe|trophy|shield|knockout)\b/i.test(String(bet.LEAGUE??""));
 const standingsRequired=!goals&&!cup&&option.type!=="Double Chance 12";
 const missingStandings=known.length<2;
 const previousForm=!goals&&form.formSource==="previous_season";
 const oneSided=goals&&r.oneSidedScoring===true;
 const evidenceRisk=sample<7||(standingsRequired&&missingStandings)||previousForm||oneSided?"High":sample<20||(standingsRequired&&maturity<1)||missingStandings?"Medium":"Low";
 const outcomeRisk=r.modelScore<70?"High":r.modelScore<85?"Medium":"Low";
 if(!r.eligible)reasons.push(r.reason||r.reasoning||"Market not eligible");
 if(r.modelScore<config.minScore)reasons.push("Model score below minimum");
 if(sample<7)warnings.push("High evidence risk: fewer than seven historical fixtures");
 if(missingStandings)warnings.push(standingsRequired?"High evidence risk: missing games played for one or both teams":"Games played unavailable; standings are supporting context for this market or cup");
 if(oneSided)warnings.push("High evidence risk: scoring history available for only one team");
 if(previousForm)warnings.push("High evidence risk: previous-season form");
 if(blacklisted)warnings.push("Blacklist warning; no automatic exclusion or score penalty");
 if(maturity!==null&&maturity<1)warnings.push("Early season: limited standings evidence");
 const table=assessStandings(bet);
 const favoredWins=form[side+"Wins"]||0,oppWins=form[(side==="home"?"away":"home")+"Wins"]||0;
 const favoredCount=favoredWins+(form[side+"Draws"]||0)+(form[side+"Losses"]||0);
 const oppSide=side==="home"?"away":"home";
 const oppCount=oppWins+(form[oppSide+"Draws"]||0)+(form[oppSide+"Losses"]||0);
 const overwhelming=form.formSource!=="previous_season"&&favoredCount>=5&&oppCount>=5&&r.modelScore>=85&&((favoredWins>=4&&oppWins<=1)||(r.modelScore>=90&&favoredWins>=3&&oppWins===0));
 if(option.type==="Straight Win"&&(!price||price>=config.longOdds||(price>=config.shortOdds&&!overwhelming)))reasons.push("Straight Win odds policy not satisfied");
 const trap=side&&table.strong&&table.favored===side&&price!==null&&price>=config.longOdds&&favoredWins>=oppWins&&form.formSource!=="previous_season"&&maturity===1?{isTrap:true,message:"Standings and recent form favor this team but win odds are relatively long; unvalidated discrepancy warning"}:null;
 if(trap)warnings.push(trap.message);
 const score=r.modelScore;
 const eligible=reasons.length===0;
 const riskLevel=outcomeRisk==="High"||evidenceRisk==="High"?"High":outcomeRisk==="Medium"||evidenceRisk==="Medium"?"Medium":"Low";
 return {...option,recommendation:{...r,confidence:score},riskLevel,evidenceRisk,outcomeRisk,adjustedScore:eligible?score:0,bestBetScore:eligible?score:0,stakeEligible:eligible,eligibilityReasons:reasons,lossRuleNotes:warnings,oddsTrapWarning:trap,actualMarketOdds:option.type==="Straight Win"?price:null};
}
export function selectBest(cards){
 const ranked=[...cards].sort((a,b)=>Number(b.stakeEligible)-Number(a.stakeEligible)||b.adjustedScore-a.adjustedScore);
 const chosen=ranked.find(c=>c.stakeEligible);
 const best=chosen?{...chosen,selectionReason:"Highest model score among eligible candidates"}:{type:"None",riskLevel:"High",stakeEligible:false,adjustedScore:0,recommendation:{bet:"AVOID",confidence:0,estimatedProbability:null,reasoning:"No candidate satisfies eligibility rules"},eligibilityReasons:["No eligible market"],lossRuleNotes:[]};
 return {ranked,best};
}
export function isTicketReady(card){return card?.stakeEligible===true&&card.riskLevel!=="High"&&!card.oddsTrapWarning?.isTrap&&card.recommendation?.confidence>=70;}
export function combinedTicketProbability(cards){const p=cards.map(c=>c.recommendation?.estimatedProbability);return p.length&&p.every(v=>typeof v==="number"&&v>=0&&v<=1)?p.reduce((a,b)=>a*b,1):null;}
