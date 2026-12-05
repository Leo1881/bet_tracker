import {recommendationEvidence} from "./recommendationEvidenceService";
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
 const invalidTable=/inconsistent|invalid|incomplete|exceed/i.test(table.reason);
 const evidenceFactors=[];
 const addEvidence=(level,reason)=>evidenceFactors.push({level,reason});
 if(!Number.isFinite(Number(sample))||Number(sample)<7)addEvidence("High","Fewer than seven historical fixtures or unknown sample");
 else if(Number(sample)<20)addEvidence("Medium","Limited historical sample (7–19 fixtures)");
 if(standingsRequired&&missingStandings)addEvidence("High","Missing games played for one or both teams");
 else if(missingStandings)addEvidence("Medium","Missing supporting standings");
 if(previousForm)addEvidence("High","Previous-season form");
 if(oneSided)addEvidence("High","One-sided scoring history");
 if(crossCompetition)addEvidence("Medium","Cross-competition historical evidence");
 if(standingsRequired&&maturity!==null&&maturity<1)addEvidence("Medium","Early-season standings");
 if(standingsRequired&&invalidTable)addEvidence("Medium","Incomplete or inconsistent standings context");
 const evidenceRisk=evidenceFactors.some(f=>f.level==="High")?"High":evidenceFactors.length?"Medium":"Low";
 const outcomeRisk=r.modelScore<70?"High":r.modelScore<85?"Medium":"Low";
 if(!r.eligible)reasons.push(r.reason||r.reasoning||"Market not eligible");
 if(r.modelScore<minimumScore)reasons.push(`Model score below minimum (${minimumScore}) for ${key??option.type}`);
 if(crossCompetition)warnings.push("Medium evidence risk: cross-competition history");
 if(standingsRequired&&invalidTable)warnings.push("Medium evidence risk: incomplete or inconsistent standings context");
 if(sample<7)warnings.push("High evidence risk: fewer than seven historical fixtures");
 if(missingStandings)warnings.push(standingsRequired?"High evidence risk: missing games played for one or both teams":"Games played unavailable; standings are supporting context for this market or cup");
 if(oneSided)warnings.push("High evidence risk: scoring history available for only one team");
 if(previousForm)warnings.push("High evidence risk: previous-season form");
 if(blacklisted)warnings.push("Blacklist warning; no automatic exclusion or score penalty");
 if(maturity!==null&&maturity<1)warnings.push("Early season: limited standings evidence");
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
 return {...option,marketKey:key,minimumScore,recommendation:{...r,confidence:score},riskLevel,evidenceRisk,evidenceFactors,outcomeRisk,adjustedScore:eligible?score:0,bestBetScore:eligible?score:0,stakeEligible:eligible,eligibilityReasons:reasons,lossRuleNotes:warnings,oddsTrapWarning:trap,actualMarketOdds:option.type==="Straight Win"?price:null};
}
export function selectBest(cards){
 const ranked=[...cards].sort((a,b)=>Number(b.stakeEligible)-Number(a.stakeEligible)||b.adjustedScore-a.adjustedScore);
 const chosen=ranked.find(c=>c.stakeEligible);
 const best=chosen?{...chosen,selectionReason:"Highest model score among eligible candidates"}:{type:"None",riskLevel:"High",stakeEligible:false,adjustedScore:0,recommendation:{bet:"AVOID",confidence:0,estimatedProbability:null,reasoning:"No candidate satisfies eligibility rules"},eligibilityReasons:["No eligible market"],lossRuleNotes:[]};
 return {ranked,best};
}
export function isTicketReady(card){return card?.stakeEligible===true&&card.riskLevel!=="High"&&!card.oddsTrapWarning?.isTrap&&card.recommendation?.confidence>=(card.minimumScore??70);}
export function combinedTicketProbability(cards){const p=cards.map(c=>c.recommendation?.estimatedProbability);return p.length&&p.every(v=>typeof v==="number"&&v>=0&&v<=1)?p.reduce((a,b)=>a*b,1):null;}
