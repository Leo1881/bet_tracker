import { fireEvent, render, screen } from "@testing-library/react";
import TeamComparisonTab from "./TeamComparisonTab";
import { resolveActiveTab } from "./TabNavigation";

const fixture = {
  COUNTRY: "GB",
  LEAGUE: "Premier",
  HOME_TEAM: "City",
  AWAY_TEAM: "United",
  DATE: "13-Dec",
  BET_ID: "2024/12/11 - 645",
};
const first = { ...fixture, DATE: "2024-12-01", RESULT: "Win", HOME_SCORE: 3, AWAY_SCORE: 1 };
const reverse = {
  ...first,
  DATE: "2024-12-02",
  HOME_TEAM: "United",
  AWAY_TEAM: "City",
  HOME_SCORE: 1,
  AWAY_SCORE: 0,
};

test("compares each pairing once using only earlier results, with venue and market switches", () => {
  expect(resolveActiveTab("teamComparison")).toBe("teamComparison");
  render(
    <TeamComparisonTab
      fixtures={[fixture, { ...fixture, BET_TYPE: "Draw" }]}
      bets={[
        first,
        first,
        reverse,
        { ...first, DATE: "2024-12-13" },
        { ...first, COUNTRY: "FR" },
      ]}
    />,
  );
  expect(screen.getAllByText(/50%/)).toHaveLength(2);
  expect(screen.getAllByText(/Outside activity window/)).toHaveLength(2);
  fireEvent.change(screen.getByLabelText("Venue"), {
    target: { value: "split" },
  });
  expect(screen.getByText(/^100%/)).toBeTruthy();
  expect(screen.getByText(/^0%/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Market"), {
    target: { value: "Over 2.5" },
  });
  expect(screen.getAllByText(/^100%/)).toHaveLength(2);
  fireEvent.click(screen.getByText("Compare all markets"));
  expect(screen.getByText("View City fixtures")).toBeTruthy();
  expect(screen.getByRole("rowheader", { name: "Double Chance" })).toBeTruthy();
});

test("offers analysis when empty and keeps unmatched opponents visible", () => {
  const go = jest.fn();
  const { rerender } = render(
    <TeamComparisonTab bets={[]} fixtures={[]} onAnalysis={go} />,
  );
  fireEvent.click(screen.getByText("Bet Recommendations"));
  expect(go).toHaveBeenCalled();
  rerender(
    <TeamComparisonTab
      bets={[first]}
      fixtures={[{ ...fixture, AWAY_TEAM: "Visitors" }]}
    />,
  );
  expect(screen.getByText("Visitors")).toBeTruthy();
  expect(screen.getByText("No matching history")).toBeTruthy();
  expect(screen.getByText(/Only 1 of 10/)).toBeTruthy();
});
