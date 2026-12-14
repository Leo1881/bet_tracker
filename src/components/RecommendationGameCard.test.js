import {render, screen} from "@testing-library/react";
import RecommendationGameCard from "./RecommendationGameCard";

const match = {match: "Alpha vs Beta", country: "X", league: "Cup"};

test.each([
  ["Agree", "text-green-300"],
  ["Compatible selection", "text-teal-300"],
  ["Different market", "text-sky-300"],
  ["Disagree", "text-rose-300"],
  ["Avoid recommended", "text-amber-300"],
])("renders the %s verdict visually and by name", (category, color) => {
  render(<RecommendationGameCard rec={{
    ...match,
    proposedBetLabel: "Home Win",
    proposedBetVerdict: {category, agrees: category === "Agree"},
  }} />);
  expect(screen.getByText("You: Home Win · " + category)).toHaveClass(color);
});

test("card distinguishes market eligibility from final selection and shows missing market odds", () => {
  const candidate = {
    type: "Double Chance", stakeEligible: false, riskLevel: "Medium", evidenceRisk: "Medium",
    recommendation: {bet: "Alpha or Draw", eligible: true, totalBets: 8, modelScore: 69},
    evidenceFactors: [{id: "sample", level: "Medium", reason: "Historical sample: limited"}],
  };
  render(<RecommendationGameCard rec={{...match, candidates: [candidate]}} expanded />);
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
  screen.getByRole("button",{name:/Why this pick/}).click();
  expect(toggle).toHaveBeenCalledWith("fixture");
  rerender(<RecommendationGameCard {...props} expanded />);
  expect(screen.getByText(/3 points ahead of Beta/)).toBeVisible();
  expect(screen.getByText(/draw also wins/)).toBeVisible();
  expect(screen.getByText(/8 of 10/)).toBeVisible();
  expect(screen.getByText("All assessed candidates")).not.toBeVisible();
});
