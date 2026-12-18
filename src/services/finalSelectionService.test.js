import {selectionDefaults,marketThresholds,assessCandidate,selectBest,isTicketReady,combinedTicketProbability} from "./finalSelectionService";
import {buildBestTicket} from "./bestTicketService";
import {replayRecommendations} from "./recommendationBacktestService";
const bet={HOME_TEAM:"A",AWAY_TEAM:"B",ODDS1:1.2,HOME_TEAM_GAMES_PLAYED:12,AWAY_TEAM_GAMES_PLAYED:12};
const option={type:"Straight Win",teamForBet:"A",recommendation:{bet:"A",confidence:90,totalBets:30}};
test("eligible candidate",()=>expect(isTicketReady(assessCandidate(option,bet))).toBe(true));
test("long odds blocked",()=>expect(assessCandidate(option,{...bet,ODDS1:1.8}).stakeEligible).toBe(false));
test("mandatory rejection cannot win",()=>expect(selectBest([assessCandidate({...option,recommendation:{...option.recommendation,mandatoryRejected:true}},bet)]).best.recommendation.bet).toBe("AVOID"));
test("blacklist warning only",()=>expect(assessCandidate(option,bet,{},true).stakeEligible).toBe(true));
test("missing season data is evidence risk",()=>expect(assessCandidate(option,{...bet,HOME_TEAM_GAMES_PLAYED:null}).evidenceRisk).toBe("High"));
test("no high risk ticket exception",()=>expect(isTicketReady({...assessCandidate(option,bet),riskLevel:"High"})).toBe(false));
test("ticket never fills with rejected candidates",()=>expect(buildBestTicket([{bestBet:{stakeEligible:false}}])).toEqual([]));
test("unvalidated probability unavailable",()=>expect(combinedTicketProbability([assessCandidate(option,bet)])).toBeNull());
test("replay excludes same day and future outcomes",()=>{const rows=[1,2,3].map(i=>({DATE:"2026-01-0"+i,COUNTRY:"X",LEAGUE:"Y",HOME_TEAM:"A",AWAY_TEAM:"B",RESULT: "Win", HOME_SCORE:1,AWAY_SCORE:0}));const r=replayRecommendations(rows,(prior,f)=>{expect(f.HOME_SCORE).toBeUndefined();expect(prior.every(p=>p.DATE<f.DATE)).toBe(true);return {type:"Straight Win",stakeEligible:true,recommendation:{bet:"A",confidence:80}};},{modelVersion:"test",holdoutStart:"2026-01-03"});expect(r.holdout.accuracy).toBe(1);expect(r.holdout.fixtures).toBe(1);});

test("cup missing standings alone is not high evidence risk",()=>expect(assessCandidate(option,{...bet,LEAGUE:"DFB Pokal",HOME_TEAM_GAMES_PLAYED:null}).evidenceRisk).toBe("Medium"));
test("goal market missing standings alone is not high evidence risk",()=>expect(assessCandidate({...option,type:"Over/Under"},{...bet,HOME_TEAM_GAMES_PLAYED:null}).evidenceRisk).toBe("Medium"));
test("one-sided goals remain high evidence risk and not ticket eligible",()=>{const c=assessCandidate({...option,type:"Over/Under",recommendation:{...option.recommendation,oneSidedScoring:true}},bet);expect(c.evidenceRisk).toBe("High");expect(isTicketReady(c)).toBe(false);});

test("all market thresholds default to 70",()=>expect(Object.values(marketThresholds)).toEqual(Array(12).fill(70)));
test("market threshold overrides are independent",()=>{
 const config={...selectionDefaults,marketThresholds:{SW:95,"Over 1.5":80}};
 const sw=assessCandidate(option,bet,{},false,config);
 expect(sw.stakeEligible).toBe(false);
 expect(sw.eligibilityReasons.join(" ")).toContain("95");
 const goals=assessCandidate({...option,type:"Over/Under",recommendation:{...option.recommendation,bet:"Over 1.5 Goals"}},bet,{},false,config);
 expect(goals.minimumScore).toBe(80);
 expect(isTicketReady(goals)).toBe(true);
});
test("double chance sides have independent thresholds",()=>{
 const config={...selectionDefaults,marketThresholds:{"1X":95,"X2":85}};
 const dc=team=>assessCandidate({...option,type:"Double Chance",teamForBet:team,recommendation:{...option.recommendation,bet:team+" or Draw"}},bet,{},false,config);
 expect(dc("A").stakeEligible).toBe(false);
 expect(dc("B").stakeEligible).toBe(true);
});
test("lower threshold does not bypass mandatory rejection",()=>{
 const c=assessCandidate({...option,recommendation:{...option.recommendation,mandatoryRejected:true}},bet,{},false,{...selectionDefaults,marketThresholds:{SW:50}});
 expect(isTicketReady(c)).toBe(false);
});

test("cross-competition evidence raises evidence risk without changing score",()=>{
 const c=assessCandidate({...option,recommendation:{...option.recommendation,evidenceSource:"same country cross-competition"}}, {...bet,LEAGUE:"Cup"});
 expect(c.evidenceRisk).toBe("Medium");
 expect(c.outcomeRisk).toBe("Low");
 expect(c.recommendation.confidence).toBe(90);
 expect(c.evidenceFactors.some(f=>/Cross-competition/.test(f.reason))).toBe(true);
});
test("small sample remains high evidence risk even with strong model score",()=>{
 const c=assessCandidate({...option,recommendation:{...option.recommendation,totalBets:4}},bet);
 expect(c.evidenceRisk).toBe("High");
 expect(c.outcomeRisk).toBe("Low");
 expect(isTicketReady(c)).toBe(false);
});
test("weak score and reliable sample remain separate",()=>{
 const c=assessCandidate({...option,recommendation:{...option.recommendation,confidence:60}}, {...bet,LEAGUE:"Cup"});
 expect(c.evidenceRisk).toBe("Low");
 expect(c.outcomeRisk).toBe("High");
 expect(isTicketReady(c)).toBe(false);
});

test("market rejection, selection threshold and evidence risk keep distinct reasons", () => {
  const card = assessCandidate({
    type: "Double Chance",
    recommendation: {bet: "A or Draw", confidence: 68, totalBets: 7, eligible: true,
      selectionAllowed: false, selectionReason: "Ranking gap below three points"},
  }, {...bet, HOME_TEAM_GAMES_PLAYED: null, HOME_TEAM_POSITION_NUMBER: 1, AWAY_TEAM_POSITION_NUMBER: 2, TOTAL_TEAMS_IN_LEAGUE: 20}, {}, true);
  expect(card.recommendation.eligible).toBe(true);
  expect(card.stakeEligible).toBe(false);
  expect(card.rejectionDetails.map(reason => reason.id)).toEqual(["market-ranking", "model-score"]);
  expect(card.evidenceFactors.map(factor => factor.id)).toEqual(["sample", "standings-missing"]);
  expect(card.lossRuleNotes).toEqual(["Blacklist warning; no automatic exclusion or score penalty"]);
});

test("one-sided DC12 and league fallback are diagnostics pending a severity policy", () => {
  const choose = composition => assessCandidate({
    type: "Double Chance 12",
    recommendation: {bet: "Home or Away", confidence: 90, totalBets: 39, dc12Evidence: {composition}},
  }, bet);
  const cards = [
    choose({home: 0, away: 39, unique: 39, oneSided: true}),
    choose({home: 0, away: 3, unique: 3, oneSided: true, leagueFallback: true}),
    choose({home: 6, away: 28, unique: 33, homeOnly: 5, awayOnly: 27, shared: 1}),
    choose({home: 16, away: 16, unique: 30, homeOnly: 14, awayOnly: 14, shared: 2}),
  ];
  expect(cards.map(card => card.evidenceFactors.map(factor => factor.id))).toEqual([
    ["one-sided-team"], ["one-sided-team", "league-fallback"], ["team-imbalance"], [],
  ]);
  expect(cards[2].evidenceFactors[0].reason).toContain("27/33 (81.8%)");
  expect(cards.every(isTicketReady)).toBe(true);
  expect(cards.every(card => card.evidenceRisk === "Low")).toBe(true);
});

test("applied cross-competition opponent evidence raises Low risk to Medium without blocking a ticket", () => {
  const assess = (historyWeight, source, totalBets = 25) => assessCandidate({
    ...option,
    recommendation: {...option.recommendation, totalBets, eligible: totalBets > 0, modelWeights: [historyWeight, 1 - historyWeight, 0],
      opponentEvidence: {total: 12, weight: 0.15, source, shared: 2}},
  }, {...bet, LEAGUE: "League Cup"});
  const used = assess(0.65, "cross-competition");
  expect(used.recommendation.opponentEvidence.effectiveWeight).toBeCloseTo(0.0975);
  expect(used.recommendation.opponentEvidence.shared).toBe(2);
  expect(used).toMatchObject({riskLevel: "Medium", evidenceRisk: "Medium", stakeEligible: true});
  expect(isTicketReady(used)).toBe(true);
  expect(assess(0.65, "competition").riskLevel).toBe("Low");
  const unused = assess(0, "cross-competition", 0);
  expect(unused.recommendation).toMatchObject({scoreEvidence: "Context-only", modelScore: 90,
    opponentEvidence: {effectiveWeight: 0, weight: 0.15}});
  expect(unused.evidenceFactors.map(factor => factor.id)).not.toContain("opponent-cross-competition");
  expect(isTicketReady(unused)).toBe(false);
});

test("primary cross-competition and one-sided totals remain distinct risk factors", () => {
  const card = assessCandidate({
    type: "Over/Under",
    recommendation: {bet: "Over 1.5", confidence: 86, totalGames: 25, oneSidedScoring: true,
      evidenceSource: "same country cross-competition", effectiveWeights: {historical: 1}},
  }, bet);
  expect(card.evidenceFactors.map(factor => [factor.id, factor.level])).toEqual([
    ["one-sided-scoring", "High"], ["cross-competition", "Medium"],
  ]);
  expect(card).toMatchObject({stakeEligible: true, evidenceRisk: "High", riskLevel: "High"});
  expect(isTicketReady(card)).toBe(false);
});

describe("favourite or draw ranking", () => {
  const odds = {ODDS1: "1.25", ODDS2: "7.5"};
  const card = (marketKey, score, stakeEligible = true) => ({
    marketKey, stakeEligible, adjustedScore: score,
    teamForBet: marketKey === "1X" ? "A" : "B",
    recommendation: {bet: marketKey, confidence: score, modelScore: score},
  });

  test.each(["Under 4.5", "12"])("promotes eligible home cover over %s and keeps original second", key => {
    const cards = [card(key, 90), card("Over 1.5", 84), card("1X", 75)];
    const {best, ranked} = selectBest(cards, odds);
    expect(ranked.map(c => c.marketKey)).toEqual(["1X", key, "Over 1.5"]);
    expect(best).toEqual(ranked[0]);
    expect(best.rankingChange).toMatchObject({originalMarket: key, originalScore: 90, promotedFrom: 3});
    expect(best.recommendation.modelScore).toBe(75);
    expect(cards[0]).toBe(ranked[1]);
    expect(cards[2].rankingChange).toBeUndefined();
  });

  test("away favourite uses X2 and retains its ticket restrictions", () => {
    const away = {...card("X2", 80), riskLevel: "High"};
    const {best} = selectBest([card("12", 91), away], {ODDS1: 5, ODDS2: 1.4});
    expect(best.marketKey).toBe("X2");
    expect(isTicketReady(best)).toBe(false);
  });

  test.each([{}, {ODDS1: 2, ODDS2: 2}, {ODDS1: 1, ODDS2: 3}, {ODDS1: 2, ODDS2: "bad"}])(
    "no clear favourite keeps the original pick with %j", prices => {
      expect(selectBest([card("12", 90), card("1X", 80)], prices).best.marketKey).toBe("12");
    });
  test("never promotes rejected or underdog cover, or overrides unrelated winners", () => {
    const other = [card("X2", 80), card("1X", 77, false)];
    expect(selectBest([card("Under 4.5", 91), ...other], odds).best.marketKey).toBe("Under 4.5");
    expect(selectBest([card("Over 1.5", 90), card("1X", 75)], odds).best.marketKey).toBe("Over 1.5");
  });
});
