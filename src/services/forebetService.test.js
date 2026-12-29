import {parseForebet, enhanceForebet, forebetVersion} from "./forebetService";
import {hybridVersion} from "./hybrid10Service";

const match = {home_team:"Everton FC", away_team:"Manchester City", date:"2026-12-29", engineVersion:hybridVersion};
const page = `Everton VS Manchester City
Prediction
29/12/2026 22:15
1X2
Round 18
Everton Manchester City
29/12/2026 22:15
18305121 - 22.7211°1.57
Head to head
04/05
2026
Everton3 - 3
(0 - 1)
Manchester City EPL
18/10/2025 Manchester City2 - 0 (0 - 0) Everton EPL
Last 6 matches
26/12/2026 Everton0 - 2 (0 - 1) Sunderland EPL
20/12/2026 Nottingham Forest2 - 1 (1 - 0) Everton EPL
06/12/2026 Everton2 - 2 (1 - 1) Fulham EPL
26/12/2026 Newcastle United1 - 2 (1 - 2) Manchester City EPL
08/12/2026 Barcelona2 - 1 (1 - 0) Manchester City UCL
home matches
26/12/2026 Everton0 - 2 (0 - 1) Sunderland EPL
29/12/2026 Everton1 - 0 Manchester City EPL`;
const card = (marketKey,modelScore,stakeEligible=true)=>({marketKey,stakeEligible,adjustedScore:modelScore,
  recommendation:{modelScore,confidence:modelScore,bet:marketKey}});
const candidates = [card("X2",79),card("Over 1.5",78),card("12",99,false),card("Under 4.5",99,false)];
const rec = {...match, candidates, primary:candidates[0],bestBet:candidates[0]};
test("full time only, no double counting across sections, app history or target match",()=>{
  const data=parseForebet(page,match,[{normalizedDate:"2026-12-20",HOME_TEAM:"Nottingham Forest",AWAY_TEAM:"Everton FC"}]);
  expect(data.games).toHaveLength(6);
  expect(data.skipped).toBe(3);
  expect(data.games[1]).toMatchObject({homeGoals:0,awayGoals:2,context:"H2H"});
  expect(data.probabilities[1]).toBeCloseTo(30/99);
  expect(data.games.every(g=>g.homeGoals+g.awayGoals>=2)).toBe(true);
});
test("partial data reorders eligible picks, retaining original and excluded cards",()=>{
  const data=parseForebet(page.replace("1X2",""),match);
  const next=enhanceForebet(rec,data);
  expect(next.engineVersion).toBe(forebetVersion);
  expect(next.primary.marketKey).toBe("Over 1.5");
  expect(next.secondary.marketKey).toBe("X2");
  expect(next.tertiary).toBeUndefined();
  expect(next.forebet.original).toEqual(["X2","Over 1.5"]);
  expect(next.originalHybrid).toBe(rec);
  expect(rec.primary.adjustedScore).toBe(79);
  expect(next.forebet.quality).toBe("Partial");
  expect(next.forebet.adjustments.every(a=>Math.abs(a.delta)<=5)).toBe(true);
  expect(()=>enhanceForebet({...rec,candidates:candidates.slice(2)},data)).toThrow(/AVOID/);
});
test("sparse reports or wrong teams cannot silently change a pick",()=>{
  expect(()=>parseForebet("Everton VS Manchester City",match)).toThrow(/Insufficient/);
  expect(()=>parseForebet(page,{...match,away_team:"Liverpool"})).toThrow(/heading/);
});
test("a different Forebet date is accepted while the card date limits historical results",()=>{
  const data = parseForebet(page,{...match,date:"2026-12-20"});
  expect(data.probabilities[1]).toBeCloseTo(30/99);
  expect(data.games.length).toBeGreaterThan(0);
  expect(data.games.every(game=>game.date < "2026-12-20")).toBe(true);
});
