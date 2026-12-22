import {render, screen, fireEvent} from "@testing-library/react";
import RecommendationGameCard from "./RecommendationGameCard";

const match = {match: "Alpha vs Beta", country: "X", league: "Cup"};

test.each(["Agree", "Compatible selection", "Different market", "Disagree", "Avoid recommended"])(
  "renders the %s verdict visually and by name", category => {
  render(<RecommendationGameCard rec={{
    ...match,
    proposedBetLabel: "Home Win",
    proposedBetVerdict: {category, agrees: category === "Agree"},
  }} />);
  expect(screen.getByText(category)).toHaveAttribute("data-verdict", category);
});

test("card distinguishes market eligibility from final selection and shows missing market odds", () => {
  const candidate = {
    type: "Double Chance", stakeEligible: false, riskLevel: "Medium", evidenceRisk: "Medium",
    recommendation: {bet: "Alpha or Draw", eligible: true, totalBets: 8, modelScore: 69},
    evidenceFactors: [{id: "sample", level: "Medium", reason: "Historical sample: limited"}],
  };
  render(<RecommendationGameCard rec={{...match, candidates: [candidate]}} expanded />);
  fireEvent.click(screen.getByRole("button", {name:/Technical details/}));
  expect(screen.getByText("Market eligible · Final selection ineligible · Ticket not ready")).toBeInTheDocument();
  expect(screen.getByText("Medium evidence risk: Historical sample: limited")).toBeInTheDocument();
  expect(screen.getByText("Recommended market odds: Not captured")).toBeInTheDocument();
});

test("labels a context-only score without suggesting historical support", () => {
  const rec = {
    ...match,
    candidates: [{
      type: "Double Chance", stakeEligible: false,
      recommendation: {bet: "Alpha or Draw", eligible: false, totalBets: 0,
        scoreEvidence: "Context-only", modelScore: 96.9,
        opponentEvidence: {hits: 4, total: 7, shared: 0, weight: 0.15, historyWeight: 0, effectiveWeight: 0}},
    }],
  };
  render(<RecommendationGameCard rec={rec} expanded />);
  fireEvent.click(screen.getByRole("button", {name:/Technical details/}));
  expect(screen.getByText("Context-only model score (uncalibrated): 96.9")).toBeInTheDocument();
  expect(screen.getByText("Available opponent evidence is unused in the final model score.")).toBeInTheDocument();
});

test("the explanation compares form and standings and keeps technical data separate", () => {
  const toggle = jest.fn();
  const rec = {...match, home_team:"Alpha", away_team:"Beta", proposedBetLabel:"Win – Home Win",
    proposedBetVerdict:{category:"Compatible selection"}, standingsContext:{homeLead:3},
    recentFormData:{homeWins:4,homeDraws:1,awayWins:2,awayLosses:2,awayDraws:1},
    bestBet:{type:"Double Chance", marketKey:"1X", stakeEligible:true, riskLevel:"Low",
      recommendation:{bet:"Alpha or Draw", confidence:88.9, totalBets:10, unbeaten:8}}};
  const props = {rec, recKey:"fixture", onToggleExpanded:toggle};
  const {rerender} = render(<RecommendationGameCard {...props} />);
  expect(screen.queryByText("Supporting evidence")).toBeNull();
  screen.getByRole("button",{name:/Compare picks/}).click();
  expect(toggle).toHaveBeenCalledWith("fixture");
  rerender(<RecommendationGameCard {...props} expanded />);
  expect(screen.getByText(/3 points ahead of Beta/)).toBeVisible();
  expect(screen.getByText(/draw also wins/)).toBeVisible();
  expect(screen.getByText(/8 of 10/)).toBeVisible();
  expect(screen.queryByText("All assessed candidates")).toBeNull();
});

test("explains retained totals and exposes the comparison without opening diagnostics", () => {
  const bestBet = {type:"Over/Under", marketKey:"Under 4.5", stakeEligible:true,
    recommendation:{bet:"UNDER 4.5", confidence:81.2, modelScore:81.2, hits:12, totalGames:13}};
  const cover = {type:"Double Chance", marketKey:"1X", stakeEligible:false, minimumScore:70,
    recommendation:{bet:"Alpha or Draw", modelScore:67.5}};
  const rec = {...match, home_team:"Alpha", away_team:"Beta", winOdds:[1.23,8.8],
    proposedBetLabel:"Win – Home Win", bestBet, candidates:[bestBet,cover]};
  render(<RecommendationGameCard rec={rec} expanded />);
  expect(screen.getByText("Alpha to win")).toBeVisible();
  expect(screen.getByText(/12 of 13/)).toBeVisible();
  expect(screen.getByText(/67.5, below the minimum of 70 for 1X/)).toBeVisible();
  expect(screen.getByRole("cell",{name:"Below minimum"})).toBeVisible();
  expect(screen.queryByText("All assessed candidates")).toBeNull();
});

test("avoid explains the selected away win and same-team cover before unrelated candidates", () => {
  const rejected = (type, teamForBet, modelScore) => ({
    type, teamForBet, stakeEligible:false, minimumScore:70,
    recommendation:{bet:teamForBet + (type === "Double Chance" ? " or Draw" : ""), modelScore},
    eligibilityReasons:["Model score below minimum (70)"],
  });
  const rec = {match:"Sable vs Stade Rennais FC", home_team:"Sable", away_team:"Stade Rennais FC",
    proposedBetLabel:"Win – Away Win", proposedBetVerdict:{category:"Avoid recommended"},
    proposedSelection:{BET_TYPE:"Win", BET_SELECTION:"Away Win", TEAM_INCLUDED:"Stade Rennais FC"},
    bestBet:{type:"None", recommendation:{bet:"AVOID"}},
    candidates:[rejected("Double Chance","Sable",67.6), rejected("Double Chance","Stade Rennais FC",48.75),
      rejected("Straight Win","Stade Rennais FC",19.16)]};
  render(<RecommendationGameCard rec={rec} />);
  expect(screen.getByText(/Stade Rennais FC to win was ruled out.*19.2.*70/)).toBeVisible();
  expect(screen.getByText("Stade Rennais FC or Draw")).toBeVisible();
  expect(screen.getByText(/48.8, below the minimum/)).toBeVisible();
  expect(screen.queryByText(/Sable or Draw/)).toBeNull();
});

test("shows the league bonus and the original selection's draw warning together", () => {
  const hero = {type:"Double Chance", marketKey:"1X", stakeEligible:true, adjustedScore:81,
    recommendation:{bet:"Alpha or Draw",modelScore:78,totalBets:20},
    leagueMarket:{key:"1X",bonus:3,wins:18,total:20}};
  const proposed = {type:"Straight Win", marketKey:"SW", recommendation:{bet:"Alpha",modelScore:72},
    leagueMarket:{key:"Home Win",proposed:true,warning:true,total:11,wins:6,drawLosses:3}};
  render(<RecommendationGameCard rec={{...match, bestBet:hero, candidates:[hero,proposed],
    home_team:"Alpha", away_team:"Beta", proposedBetLabel:"Win – Home Win"}} />);
  expect(screen.getByText(/League bonus · 1X/)).toBeInTheDocument();
  expect(screen.getByText(/League warning · Home Win/)).toBeInTheDocument();
  expect(screen.getByText(/Draws accounted for 3 of your 5 losses/)).toBeInTheDocument();
});

test("team badges identify the ranked side and settled market record", () => {
  const badges = new Map([['["x","cup","beta"]', {rank:3, market:"Over 1.5", wins:18, sample:20, winRate:90}]]);
  render(<RecommendationGameCard rec={{...match, home_team:"Alpha", away_team:"Beta"}} badges={badges} />);
  expect(screen.getByText("🏆 Beta #3").parentElement).toHaveTextContent("Over 1.5 · 90.0% (18/20 picks won)");
  expect(screen.queryByText(/🏆 Alpha/)).toBeNull();
});
