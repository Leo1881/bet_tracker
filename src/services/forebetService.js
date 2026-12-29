import {normalizeFixtureDate} from "../utils/fixtureDate";
import {hybridVersion} from "./hybrid10Service";

export const forebetVersion = hybridVersion + "-forebet1";
const clean = name => String(name ?? "").normalize("NFD").replace(/\p{M}/gu, "")
  .toLowerCase().replace(/\bfc\b/g, "").replace(/[^\p{L}\p{N}]/gu, "");
const team = name => clean(String(name).replace(/ \[[^\]]+\]$/, ""));

function forecast(text) {
  // Forebet often copies the three columns and predicted result without separators.
  const table = text.split(/head to head|match intro|last \d+ matches/i)[0];
  const row = table.split(/\d{1,2}:\d{2}/).pop().trim();
  const match = row.match(/^(\d{1,2})[%\s]+(\d{1,2})[%\s]+(\d{1,2})(?=\s|%|$)/) || row.match(/^(\d{2})\s*%?\s*(\d{2})\s*%?\s*(\d{2})(?=\s|%|[12X]|$)/i);
  if (!match || !/1\s*X\s*2/i.test(table)) return null;
  const values = match.slice(1).map(Number);
  const sum = values.reduce((a,b)=>a+b);
  return Math.abs(sum-100)<=1 ? values.map(x=>x/sum) : null;
}

export function parseForebet(raw, rec, history = []) {
  const text = raw.replace(/\s+/g," ").replace(/(\d{2}\/\d{2})\s*\/?\s*(20\d{2})\b/g,"$1/$2").trim();
  const header = text.split(/\bprediction\b|\d{1,2}\/\d{1,2}\/\d{4}|head to head|last \d+ matches/i)[0];
  const [h,a] = [team(rec.home_team),team(rec.away_team)];
  const title = clean(header);
  if (!h || !a || h===a || !["vs","v",""].some(sep=>title.endsWith(h+sep+a))) {
    throw Error("Include the Forebet heading with both teams in home vs away order. Check the team names.");
  }
  const date = normalizeFixtureDate(rec.date,rec.betId);
  if (!date) throw Error("Check the fixture date before recalculating.");
  const headerDate = text.split(/head to head|last \d+ matches/i)[0].match(/(\d{2})\/(\d{2})\/(\d{4})\s+\d{1,2}:\d{2}/);
  if (headerDate && headerDate[3]+"-"+headerDate[2]+"-"+headerDate[1] !== date) {
    throw Error("Forebet and the card show different fixture dates. Check the fixture before applying.");
  }
  // A team can appear in multiple sections and competitions. Count it once per day.
  const known = new Set();
  for (const m of history) {
    if (m.TEAM_CATEGORY && rec.team_category && m.TEAM_CATEGORY!==rec.team_category) continue;
    for (const name of [m.HOME_TEAM,m.AWAY_TEAM]) known.add(m.normalizedDate+team(name));
  }
  const games = [];
  let skipped = 0;
  const rows = text.split(/(?=\b\d{2}\/\d{2}\/\d{4}\b)/);
  for (const row of rows) {
    const match = row.match(/^(\d{1,2})[%\s]+(\d{1,2})[%\s]+(\d{1,2})(?=\s|%|$)/) || row.match(/^(\d{2})\/(\d{2})\/(\d{4})\s+(?!\d{1,2}:)(.{1,90}?)\s*(\d{1,2})\s*[-–:]\s*(\d{1,2})\s*(?:\(\s*\d+\s*[-–:]\s*\d+\s*\)\s*)?(.{1,100})/);
    if (!match) continue;
    const [,day,month,year,left,x,y,right] = match;
    const when = normalizeFixtureDate(year+"-"+month+"-"+day);
    const home = [h,a].find(n=>clean(left)===n);
    const away = [h,a].find(n=>clean(right).startsWith(n));
    if ((!home && !away) || home===away) continue;
    const ids = [home,away].filter(Boolean).map(n=>when+n);
    if (!when || when>=date || ids.some(id=>known.has(id))) { skipped++; continue; }
    ids.forEach(id=>known.add(id));
    // Orient previous results to the current fixture. H2H uses both sides only once.
    const forward = home===h || away===a;
    games.push({date:when, homeGoals:Number(forward?x:y), awayGoals:Number(forward?y:x),
      context:home && away ? "H2H" : forward ? "Same venue role" : "Other venue role"});
  }
  const probabilities = forecast(text);
  if (games.length<3 && !probabilities) {
    throw Error("Insufficient new data. Include the 1X2 table or at least three distinct prior results. Current pick unchanged.");
  }
  return {games, probabilities, skipped, quality:games.length>=10 && probabilities ? "Comprehensive" : "Partial"};
}

function outcome(card) {
  const key = card.marketKey;
  if (key==="SW") return card.recommendation.side==="home" ? [1,0,0] :
    card.recommendation.side==="away" ? [0,0,1] : null;
  return {"1X":[1,1,0],X2:[0,1,1],12:[1,0,1]}[key];
}

function adjust(card, data) {
  const mask = outcome(card);
  const over = /^Over (\d+\.5)$/.exec(card.marketKey);
  if (!mask && !over) return card;
  const base = card.recommendation.modelScore;
  const observations = [];
  for (const {homeGoals:x,awayGoals:y,context} of data.games) {
    const hit = over ? Number(x+y>Number(over[1])) : mask[x>y?0:x===y?1:2];
    observations.push({value:100*hit, weight:context==="Other venue role" ? 0.5 : 1});
  }
  if (mask && data.probabilities) {
    observations.push({value:100*data.probabilities.reduce((s,p,i)=>s+p*mask[i],0),weight:3});
  }
  if (!observations.length) return {...card};
  // Experimental ranking only. Shrink sparse observations and cap shifts at five points.
  const weight = observations.reduce((s,o)=>s+o.weight,0);
  const signal = observations.reduce((s,o)=>s+o.value*o.weight,0)/weight;
  const delta = Math.max(-5,Math.min(5,(signal-base)*Math.min(weight/60,0.2)));
  return {...card, adjustedScore:card.adjustedScore+delta, forebetDelta:delta};
}

export function enhanceForebet(original, data) {
  const eligible = original.candidates.filter(c=>c.stakeEligible && !/^Under/i.test(c.marketKey));
  if (!eligible.length) throw Error("No eligible markets. Hybrid 10 retains AVOID.");
  const scored = eligible.map(c=>adjust(c,data));
  if (!scored.some(c=>c.forebetDelta!=null)) throw Error("No usable evidence for eligible markets.");
  // Keep existing Hybrid promotions on ties and when the supplementary evidence is neutral.
  const first = {...scored[0]};
  scored[0] = first;
  first.adjustedScore = Math.max(...eligible.map(x=>x.adjustedScore))+(first.forebetDelta||0);
  const score = c => c.adjustedScore;
  scored.sort((a,b)=>score(b)-score(a));
  const [winner,secondary,tertiary] = scored;
  const reason = "Forebet review of eligible Hybrid 10 markets. Original pick was "+original.primary.recommendation.bet+".";
  const primary = {...winner, selectionReason:reason,
    rankingChange:{rule:"manual-forebet",originalPick:original.primary.recommendation.bet},
    recommendation:{...winner.recommendation,reasoning:reason+" "+(winner.recommendation.reasoning||"")}};
  const label = c=>c?.recommendation.bet ?? null;
  const tiers = list=>list.slice(0,3).map(label);
  const forebet = {...data, originalVersion:original.engineVersion,
    original:tiers(eligible), enhanced:tiers(scored),
    adjustments:scored.map(c=>({pick:label(c), delta:c.forebetDelta??0, ranking:score(c)}))};
  return {...original, forebet, originalHybrid:original, engineVersion:forebetVersion,
    bestBet:primary, primary, secondary, tertiary,
    candidates:[primary,...scored.slice(1),...original.candidates.filter(c=>!eligible.includes(c))],
    odds:primary.actualMarketOdds??null, confidence:primary.recommendation.confidence,
    oddsTrapOnBestBet:!!primary.oddsTrapWarning?.isTrap,
    lossRuleNotes:[...new Set(scored.slice(0,3).flatMap(c=>c.lossRuleNotes??[]))]};
}
