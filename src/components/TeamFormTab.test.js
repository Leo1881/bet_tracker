import { fireEvent, render, screen } from "@testing-library/react";
import TeamFormTab from "./TeamFormTab";
import {
  indexForm,
  leaderboard,
  defaults,
  cutoff,
  summarize,
} from "../services/teamForm";

const match = {
  DATE: "13-Dec",
  BET_ID: "2026/12/11 - 645",
  HOME_TEAM: "City",
  AWAY_TEAM: "United",
  COUNTRY: "GB",
  LEAGUE: "Premier",
  RESULT: "Win", HOME_SCORE: 2,
  AWAY_SCORE: 1,
};
test("activity qualifies a team without truncating its history", () => {
  const today = "2027-04-02";
  const draw = {
    ...match,
    DATE: "02-Jan",
    BET_ID: "2026/12/30 - 646",
    HOME_SCORE: 1,
  };
  const teams = indexForm(
    [
      draw,
      match,
      { ...match, BET_TYPE: "Other" },
      { ...match, DATE: "2027-04-03" },
      { ...match, DATE: "2027-03-30", HOME_SCORE: "" },
    ],
    today,
  );
  const filters = { ...defaults, rate: 0, minimum: 1 };
  const [city, united] = leaderboard(teams, filters, today);
  expect(city.games.map((g) => g.normalizedDate)).toEqual([
    "2027-01-02",
    "2026-12-13",
  ]);
  expect(city.rate).toBe(50);
  expect(united.rate).toBe(0);
  expect(summarize(city.games, "Double Chance").rate).toBe(100);
  for (const market of ["Over 2.5", "Under 2.5", "Draw", "Double Chance"])
    expect(summarize(united.games, market).rate).toBe(50);
  expect(leaderboard(teams, filters, "2027-04-03")).toHaveLength(0);
  expect(
    leaderboard(teams, { ...filters, venue: "Away" }, today).map((t) => t.name),
  ).toEqual(["United"]);
  expect(cutoff("2024-05-31", "3 months")).toBe("2024-02-29");
});
test("paginates qualified teams, searches below thresholds and expands scores", () => {
  const bets = Array.from({ length: 260 }, (_, i) => ({
    ...match,
    DATE: new Date(Date.now() - ((i % 10) + 1) * 86400000)
      .toISOString()
      .slice(0, 10),
    HOME_TEAM: "Club " + Math.floor(i / 10),
  }));
  render(<TeamFormTab bets={bets} />);
  expect(screen.getAllByRole("button", { name: /Club/ })).toHaveLength(25);
  fireEvent.click(screen.getByText("Next"));
  expect(screen.getAllByRole("button", { name: /Club/ })).toHaveLength(1);
  fireEvent.change(screen.getByLabelText("Search team"), {
    target: { value: "United" },
  });
  fireEvent.click(screen.getByRole("button", { name: /United/ }));
  expect(screen.getAllByText("× Miss")).toHaveLength(10);
  fireEvent.click(screen.getByText("Overview"));
  expect(screen.getByRole("button", { name: "Over 2.5" })).toBeTruthy();
});
