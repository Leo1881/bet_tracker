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

test("switching slips grades the saved pick against a shared score and clears the previous loss", async () => {
  const originalFetch = global.fetch;
  const game = {home_team:"SC Braga", away_team:"Academico de Viseu FC", date:"2026-12-22",
    actual_home_score:3, actual_away_score:2, actual_result:null};
  global.fetch = jest.fn(async url => ({
    ok:true, json:async () => url.endsWith("/bet-ids") ? ["663", "664"] :
      url.endsWith("663") ? [{...game, bet_id:"663", primary_recommendation:"UNDER 4.5",
        system_prediction_accurate:false, system_primary_correct:false}] :
        [{...game, bet_id:"664", primary_recommendation:"AVOID", system_prediction_accurate:null}],
  }));
  try {
    render(<RecommendationAnalysisTab />);
    await screen.findByRole("option", {name:"663"});
    const select = screen.getByRole("combobox");
    fireEvent.change(select, {target:{value:"663"}});
    await screen.findByText(/Primary: UNDER 4.5/);
    expect(within(screen.getByRole("region", {name:"Betslip summary"})).getByText(/❌ Wrong/).previousElementSibling).toHaveTextContent("1");
    fireEvent.change(select, {target:{value:"664"}});
    await screen.findByText(/Primary: AVOID/);
    expect(screen.queryByText(/UNDER 4.5/)).toBeNull();
    expect(within(screen.getByRole("region", {name:"Betslip summary"})).getByText(/❌ Wrong/).previousElementSibling).toHaveTextContent("0");
    expect(screen.getByText("Actual Recommendations").previousElementSibling).toHaveTextContent("0");
  } finally {
    global.fetch = originalFetch;
  }
});
