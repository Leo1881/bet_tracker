import { fireEvent, render, screen, within } from "@testing-library/react";
import RecommendationAnalysisTab from "./RecommendationAnalysisTab";

test("grades AVOID decisions by the recorded bet outcome and excludes them from pick accuracy", async () => {
  const originalFetch = global.fetch;
  const rows = [
    ["Adhyaksa", "AVOID", "Loss", null],
    ["Town", "Avoid (Blacklisted)", "Win", null],
    ["Athletic", "AVOID", "Push", null],
    ["Rovers", "AVOID", "", null],
    ["United", "Home Win", "Win", true],
    ["County", "Away Win", "Loss", null],
  ].map(([home_team, primary_recommendation, actual_result, system_prediction_accurate]) => ({
    home_team, primary_recommendation, actual_result, system_prediction_accurate,
    away_team: "City", bet_selection: "X2", bet_id: "slip-1", date: "2026-12-08",
  }));
  global.fetch = jest.fn(async url => ({
    ok: true, json: async () => url.endsWith("/bet-ids") ? ["slip-1"] : rows,
  }));
  try {
    render(<RecommendationAnalysisTab />);
    await screen.findByRole("option", {name: "slip-1"});
    fireEvent.change(screen.getByRole("combobox"), {target: {value: "slip-1"}});
    const avoid = await screen.findByRole("region", {name: "AVOID recommendations"});
    const summary = within(screen.getByRole("region", {name: "Betslip summary"}));
    for (const [label, count] of [["Total Fixtures", "6"], ["Actual Recommendations", "2"], ["AVOID", "4"], ["⏳ Pending", "0"]]) {
      expect(summary.getByText(label).previousElementSibling.textContent).toBe(count);
    }
    expect(summary.getByText(/Unscorable picks included/)).toHaveTextContent("1");
    expect(within(avoid).getByText("1 of 2 bets lost after an AVOID recommendation (50.0%).")).toBeInTheDocument();
    expect(within(avoid).getAllByRole("definition").map(node => node.textContent)).toEqual(["1", "1", "2"]);
    expect(screen.getByText("100.0%")).toBeInTheDocument();
    expect(screen.getByText("AVOID helped")).toBeInTheDocument();
    expect(screen.getByText("AVOID missed")).toBeInTheDocument();
    fireEvent.change(screen.getAllByRole("combobox").at(-1), {target: {value: "avoid"}});
    expect(screen.queryByText("United vs City")).not.toBeInTheDocument();
    expect(screen.getByText("Adhyaksa vs City")).toBeInTheDocument();
  } finally {
    global.fetch = originalFetch;
  }
});
