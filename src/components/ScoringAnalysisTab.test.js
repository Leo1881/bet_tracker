import { fireEvent, render, screen, within } from "@testing-library/react";
import ScoringAnalysisTab from "./ScoringAnalysisTab";

const date = day => new Date(Date.UTC(2026, 9, day)).toISOString().slice(0, 10);
const rows = (count, country = "ZA", home = "City", away = "United") => Array.from({length: count}, (_, index) => ({
  DATE: date(index + 1), COUNTRY: country, LEAGUE: "Premier", HOME_TEAM: home, AWAY_TEAM: away,
  HOME_SCORE: index % 4, AWAY_SCORE: 1, RESULT: "Pending",
}));

test("updates automatically, retains blacklisted teams, and keeps expansion stable through sorting and fixture paging", () => {
  const {rerender} = render(<ScoringAnalysisTab bets={[]} />);
  expect(screen.getByText("No historical data is loaded.")).toBeInTheDocument();
  rerender(<ScoringAnalysisTab bets={[...rows(12), ...rows(6, "GB")]} isTeamBlacklisted={name => name === "City"} />);
  expect(screen.getByRole("status")).toHaveTextContent("4 qualifying");
  expect(screen.getAllByText("Blacklisted")).toHaveLength(2);
  expect(screen.queryByRole("table", {name: "Recorded fixture history"})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", {name: "Show scoring details for City, Premier, ZA"}));
  expect(screen.getByRole("table", {name: "Total goal distribution"})).toBeInTheDocument();
  expect(screen.getByRole("table", {name: "Venue breakdown in selected period"})).toHaveTextContent("Insufficient sample");
  expect(screen.getByRole("table", {name: "Recorded fixture history"})).toHaveTextContent(date(12));
  fireEvent.click(within(screen.getByRole("group", {name: "Fixture history pagination"})).getByRole("button", {name: "Next"}));
  expect(screen.getByRole("table", {name: "Recorded fixture history"})).toHaveTextContent(date(1));
  fireEvent.click(screen.getByRole("button", {name: "Team", exact: true}));
  expect(screen.getByRole("button", {name: "Hide scoring details for City, Premier, ZA"})).toBeInTheDocument();
  expect(screen.getByRole("button", {name: "Show scoring details for City, Premier, GB"})).toBeInTheDocument();
  fireEvent.click(within(screen.getByRole("group", {name: "Venue"})).getByRole("button", {name: "Away"}));
  expect(screen.getByRole("status")).toHaveTextContent("2 qualifying");
  fireEvent.click(screen.getByRole("button", {name: "Reset filters"}));
  expect(screen.queryByRole("table", {name: "Recorded fixture history"})).not.toBeInTheDocument();
  expect(screen.getByRole("button", {name: "Overall"})).toHaveAttribute("aria-pressed", "true");
});

test("provides dependent geography, range errors, advanced bounds and expandable conflict records", async () => {
  const source = [...rows(6), ...rows(6, "GB"), {...rows(1)[0], HOME_SCORE: 9}];
  render(<ScoringAnalysisTab bets={source} />);
  const country = screen.getByRole("combobox", {name: "Country"});
  const league = screen.getByRole("combobox", {name: "League"});
  fireEvent.change(country, {target: {value: "za"}});
  fireEvent.change(league, {target: {value: within(league).getByRole("option", {name: "Premier"}).value}});
  fireEvent.change(country, {target: {value: "gb"}});
  expect(league).toHaveValue("");
  fireEvent.change(screen.getByRole("combobox", {name: "Historical date range"}), {target: {value: "custom"}});
  expect(screen.getByRole("alert")).toHaveTextContent("Enter a valid start and end date");
  fireEvent.click(screen.getByRole("button", {name: "Reset filters"}));
  fireEvent.click(screen.getByText("Advanced scoring filters and sorting"));
  fireEvent.change(screen.getByRole("spinbutton", {name: "Minimum BTTS Yes"}), {target: {value: "101"}});
  expect(screen.getByRole("alert")).toHaveTextContent("0 to 100");
  fireEvent.click(screen.getByRole("button", {name: "Reset filters"}));
  fireEvent.click(screen.getByText("Historical score integrity diagnostics"));
  const conflicts = await screen.findByRole("table", {name: "Conflicting fixtures in full dataset"});
  expect(conflicts).toHaveTextContent("0–1, 9–1");
  expect(screen.getByText("Filtered venue, geography, dates and team search before qualification")).toBeInTheDocument();
});
