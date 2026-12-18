import {recommendationEvidence, sampleLabel} from "./recommendationEvidenceService";
import {assessStandings} from "./standingsService";
export const selectionDefaults={minScore:70,shortOdds:1.4,longOdds:1.7,maturityGames:10};
const norm=v=>String(v??"").trim().toLowerCase();
export const marketThresholds=Object.freeze(Object.fromEntries(["SW","1X","X2","12",...["Over","Under"].flatMap(side=>[1.5,2.5,3.5,4.5].map(line=>side+" "+line))].map(key=>[key,70])));
export function marketKey(option,bet){
 const pick=norm(option.recommendation?.bet);
 if(option.type==="Straight Win")return "SW";
 if(option.type==="Double Chance 12")return "12";
 if(option.type==="Double Chance"){
   if(pick===norm(bet.HOME_TEAM)+" or draw")return "1X";
   if(pick===norm(bet.AWAY_TEAM)+" or draw")return "X2";
 }
 if(option.type==="Over/Under"){
   const match=pick.match(/^(over|under) ([1-4]\.5)(?: goals)?$/);
   if(match)return match[1][0].toUpperCase()+match[1].slice(1)+" "+match[2];
 }
 return null;
}
const validOdds=v=>Number.isFinite(Number(v))&&Number(v)>1?Number(v):null;
export function assessCandidate(option,bet,form={},blacklisted=false,config=selectionDefaults){
 const r=recommendationEvidence(option.recommendation), reasons=[], warnings=[];
 const historyWeight=r.modelWeights?.[0]??(option.type==="Double Chance"?r.weights?.[0]:r.effectiveWeights?.historical);
 const contextWeights=r.modelWeights??(option.type==="Double Chance"?r.weights:Object.values(r.effectiveWeights??{}));
 const scoreEvidence=historyWeight===0&&contextWeights.some(weight=>weight>0)?"Context-only":
   (r.totalBets??r.totalGames??0)>0 ? ((r.totalBets??r.totalGames)<20?"Historically supported with limited evidence":"Historically supported") : null;
 const opponent=r.opponentEvidence?{
   ...r.opponentEvidence,
   historyWeight:historyWeight??0,
   effectiveWeight:r.opponentEvidence.weight*(historyWeight??0)*(r.fallbackMultiplier??1),
 }:null;
 const key=marketKey(option,bet);
 const configured=config.marketThresholds?.[key]??(config.minScore!==selectionDefaults.minScore?config.minScore:marketThresholds[key])??config.minScore??70;
 const minimumScore=typeof configured==="number"&&Number.isFinite(configured)&&configured>=0&&configured<=100?configured:70;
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
 const table=assessStandings(bet);
 const crossCompetition=/cross.competition/i.test(String(r.evidenceSource??r.dc12Evidence?.source??""));
 const invalidTable=/inconsistent|invalid|incomplete|exceed/i.test(table.reason) &&
   !(missingStandings && table.reason === "Incomplete points or games played");
 const evidenceFactors=[];
 const addEvidence=(id,level,reason)=>evidenceFactors.push({id,level,reason});
 if(sample<20)addEvidence("sample",sample<7?"High":"Medium",`Historical sample: ${sampleLabel(sample)} (${sample} fixtures)`);
 if(standingsRequired&&missingStandings)addEvidence("standings-missing","High","Missing games played for one or both teams");
 else if(missingStandings)addEvidence("standings-missing","Medium","Missing supporting standings");
 if(previousForm)addEvidence("previous-form","High","Previous-season form");
 if(oneSided)addEvidence("one-sided-scoring","High",r.coverage
   ? `One-sided scoring history: ${r.coverage.home===0?"home":"away"} team has no fixtures` : "One-sided scoring history");
 if(crossCompetition)addEvidence("cross-competition","Medium","Cross-competition historical evidence");
 if(standingsRequired&&maturity!==null&&maturity<1)addEvidence("early-season","Medium","Early-season standings");
 if(standingsRequired&&invalidTable)addEvidence("standings-quality","Medium","Incomplete or inconsistent standings context");
 const coverage=r.coverage??r.dc12Evidence?.composition??opponent?.coverage;
 if(coverage?.oneSided&&!oneSided)addEvidence("one-sided-team","Diagnostic",
   `One-sided team history: ${coverage.home===0?"home":"away"} team has no fixtures`);
 if(coverage?.leagueFallback)addEvidence("league-fallback","Diagnostic","Historical baseline uses league fallback fixtures");
 if(coverage?.home>0&&coverage?.away>0&&coverage.homeOnly!==coverage.awayOnly){
   const pct=count=>(100*count/coverage.unique).toFixed(1);
   addEvidence("team-imbalance","Diagnostic",
     `Uneven team coverage: home-only ${coverage.homeOnly}/${coverage.unique} (${pct(coverage.homeOnly)}%), away-only ${coverage.awayOnly}/${coverage.unique} (${pct(coverage.awayOnly)}%), shared ${coverage.shared}`);
 }
 if(opponent?.effectiveWeight>0&&/cross.competition/i.test(opponent.source))
   addEvidence("opponent-cross-competition","Medium","Applied independent opponent history comes from another competition");
 const evidenceRisk=evidenceFactors.some(f=>f.level==="High")?"High":evidenceFactors.some(f=>f.level==="Medium")?"Medium":"Low";
 const outcomeRisk=r.modelScore<70?"High":r.modelScore<85?"Medium":"Low";
 const reject = (id, reason) => reasons.push({id, reason});
 const marketReasons=r.eligible?[]:r.marketReasons?.length?r.marketReasons:
   [{id:"market",reason:r.selectionReason||r.reason||r.reasoning||"Market not eligible"}];
 if(r.eligible && r.selectionAllowed===false)reject("market-ranking",r.selectionReason);
 if(r.modelScore<minimumScore)reject("model-score",`Model score below minimum (${minimumScore}) for ${key??option.type}`);
 if(blacklisted)warnings.push("Blacklist warning; no automatic exclusion or score penalty");
 const favoredWins=form[side+"Wins"]||0,oppWins=form[(side==="home"?"away":"home")+"Wins"]||0;
 const favoredCount=favoredWins+(form[side+"Draws"]||0)+(form[side+"Losses"]||0);
 const oppSide=side==="home"?"away":"home";
 const oppCount=oppWins+(form[oppSide+"Draws"]||0)+(form[oppSide+"Losses"]||0);
 const overwhelming=form.formSource!=="previous_season"&&favoredCount>=5&&oppCount>=5&&r.modelScore>=85&&((favoredWins>=4&&oppWins<=1)||(r.modelScore>=90&&favoredWins>=3&&oppWins===0));
 if(option.type==="Straight Win"&&(!price||price>=config.longOdds||(price>=config.shortOdds&&!overwhelming)))reject("straight-win-odds", "Straight Win odds policy not satisfied");
 const trap=side&&table.strong&&table.favored===side&&price!==null&&price>=config.longOdds&&favoredWins>=oppWins&&form.formSource!=="previous_season"&&maturity===1?{isTrap:true,message:"Standings and recent form favor this team but win odds are relatively long; unvalidated discrepancy warning"}:null;
 if(trap)warnings.push(trap.message);
 const score=r.modelScore;
 const eligible=marketReasons.length===0&&reasons.length===0;
 const rejectionDetails=[...marketReasons,...reasons];
 const informationalWarnings=warnings.map(reason=>reason===trap?.message?{id:"odds-discrepancy",reason}:{id:"blacklist",reason:option.teamForBet?`Blacklist applies to the selected team, ${option.teamForBet}`:"Blacklist applies to a team in this two-team market"});
 const riskLevel=outcomeRisk==="High"||evidenceRisk==="High"?"High":outcomeRisk==="Medium"||evidenceRisk==="Medium"?"Medium":"Low";
 return {...option,marketKey:key,minimumScore,recommendation:{...r,confidence:score,scoreEvidence,opponentEvidence:opponent},riskLevel,evidenceRisk,evidenceFactors,outcomeRisk,adjustedScore:eligible?score:0,bestBetScore:eligible?score:0,stakeEligible:eligible,marketReasons,selectionRejections:reasons,informationalWarnings,rejectionDetails,eligibilityReasons:rejectionDetails.map(item=>item.reason),lossRuleNotes:warnings,oddsTrapWarning:trap,actualMarketOdds:option.type==="Straight Win"?price:null};
}
export function selectBest(cards, bet = {}){
 const ranked=[...cards].sort((a,b)=>Number(b.stakeEligible)-Number(a.stakeEligible)||b.adjustedScore-a.adjustedScore||b.recommendation.modelScore-a.recommendation.modelScore);
 const chosen=ranked.find(c=>c.stakeEligible);
 // Reorder only after all market and selection checks. Ticket checks stay independent.
 if (chosen && ["12", "Under 4.5"].includes(chosen.marketKey)) {
   const home = validOdds(bet.ODDS1);
   const away = validOdds(bet.ODDS2);
   if (home !== null && away !== null && home !== away) {
     const favourite = home < away ? "1X" : "X2";
     const index = ranked.findIndex(card => card.stakeEligible && card.marketKey === favourite);
     if (index > 0) {
       const promoted = ranked.splice(index, 1)[0];
       const rankingChange = {
         rule: "favourite-or-draw",
         originalMarket: chosen.marketKey,
         originalPick: chosen.recommendation.bet,
         originalScore: chosen.recommendation.modelScore,
         promotedFrom: index + 1,
         promotedMarket: favourite,
         promotedPick: promoted.recommendation.bet,
       };
       const original = chosen.marketKey === "12" ? "Home or Away (12)" : "Under 4.5";
       const selectionReason = `${original} ranked first on score. The engine preferred ${promoted.teamForBet} or Draw because ${promoted.teamForBet} had the shorter win odds and this option passed the selection checks.`;
       const best = {...promoted, rankingChange, selectionReason};
       ranked.unshift(best);
       return {ranked, best};
     }
   }
 }
 const best=chosen?{...chosen,selectionReason:chosen.leagueMarket?.bonus ? "Highest ranking score after the league bonus" : "Highest model score among eligible candidates"}:{type:"None",riskLevel:"High",stakeEligible:false,adjustedScore:0,recommendation:{bet:"AVOID",confidence:0,estimatedProbability:null,reasoning:"No candidate satisfies eligibility rules"},eligibilityReasons:["No eligible market"],lossRuleNotes:[]};
 return {ranked,best};
}
export function isTicketReady(card){return card?.stakeEligible===true&&card.riskLevel!=="High"&&!card.oddsTrapWarning?.isTrap&&card.recommendation?.confidence>=(card.minimumScore??70);}
export function ticketReadinessReasons(card) {
 if(isTicketReady(card))return [];
 const reasons=[];
 if(!card?.stakeEligible)reasons.push({id:"final-selection",reason:"Final selection requirements are unmet"});
 if(card?.riskLevel==="High")reasons.push({id:"overall-risk",reason:"Overall Risk is High"});
 if(card?.oddsTrapWarning?.isTrap)reasons.push({id:"odds-discrepancy",reason:"Odds discrepancy blocks ticket readiness"});
 if(card?.stakeEligible&&!(card.recommendation?.confidence>=(card.minimumScore??70)))
   reasons.push({id:"ticket-score",reason:"Model score is below the ticket minimum"});
 return reasons;
}
export function combinedTicketProbability(cards){const p=cards.map(c=>c.recommendation?.estimatedProbability);return p.length&&p.every(v=>typeof v==="number"&&v>=0&&v<=1)?p.reduce((a,b)=>a*b,1):null;}
