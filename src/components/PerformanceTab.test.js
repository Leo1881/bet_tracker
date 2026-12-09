import { fireEvent, render, screen, within } from "@testing-library/react";
import { prepareDashboardHistory } from "../services/dashboardService";
import PerformanceTab from "./PerformanceTab";

const row = (date, country, league, overrides = {}) => ({
  DATE: date, COUNTRY: country, LEAGUE: league, HOME_TEAM: "United", AWAY_TEAM: "City",
  BET_TYPE: "Win", BET_SELECTION: "Home Win", RESULT: "Win", ...overrides,
});
const makeRows = (country, league, count = 30) => Array.from({length: count}, (_, index) =>
  row(`2026-10-${String(index + 1).padStart(2, "0")}`, country, league));

test("keeps identically named league details separate through sorts, filters markets and expands country competitions", () => {
  const history = prepareDashboardHistory([
    ...makeRows("ZA", "Premier"), ...makeRows("GB", "Premier"), ...makeRows("ZA", "Cup", 1),
    row("2026-10-01", "ZA", "Premier", {BET_TYPE: "Under 2.5", BET_SELECTION: "Under 2.5"}),
  ]);
  render(<PerformanceTab history={history} />);
  expect(screen.queryByRole("table", {name: "Exact market breakdown"})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", {name: "Show details for Premier, ZA"}));
  expect(screen.getByRole("table", {name: "Exact market breakdown"})).toHaveTextContent("Under 2.5");
  fireEvent.click(screen.getByRole("button", {name: "Country"}));
  expect(screen.getByRole("button", {name: "Hide details for Premier, ZA"})).toBeInTheDocument();
  expect(screen.getByRole("button", {name: "Show details for Premier, GB"})).toBeInTheDocument();

  const market = screen.getByRole("combobox", {name: "Market"});
  fireEvent.change(market, {target: {value: within(market).getByRole("option", {name: "Under 2.5"}).value}});
  expect(screen.getByText("No matching groups have at least 30 settled selections.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", {name: "Reset filters"}));
  expect(screen.queryByRole("table", {name: "Exact market breakdown"})).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", {name: "Countries"}));
  fireEvent.click(screen.getByRole("button", {name: "Show details for ZA"}));
  expect(screen.getByRole("table", {name: "Competitions in this country"})).toHaveTextContent("Cup");
  fireEvent.click(screen.getByRole("button", {name: "Reset filters"}));
  expect(screen.getByRole("button", {name: "Leagues"})).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("columnheader", {name: "Settled"})).toHaveAttribute("aria-sort", "descending");
});

test("resets page on filtering, exposes diagnostics, validates custom ranges and distinguishes empty views", () => {
  const rows = Array.from({length: 26}, (_, index) => makeRows("ZA", `League ${String(index).padStart(2, "0")}`, 5)).flat();
  const {rerender} = render(<PerformanceTab history={prepareDashboardHistory([])} />);
  expect(screen.getByText("No historical data is loaded.")).toBeInTheDocument();
  rerender(<PerformanceTab history={prepareDashboardHistory(rows)} />);
  expect(screen.getByText(/26 matching · 0 qualifying · 26 below minimum/)).toBeInTheDocument();
  fireEvent.change(screen.getByRole("combobox", {name: "Minimum settled selections"}), {target: {value: "5"}});
  fireEvent.click(screen.getByRole("button", {name: "Next"}));
  expect(screen.getByText("Page 2 of 2 · Rows 26–26")).toBeInTheDocument();
  fireEvent.change(screen.getByRole("searchbox"), {target: {value: "league 0"}});
  expect(screen.getByText("Page 1 of 1 · Rows 1–10")).toBeInTheDocument();
  fireEvent.change(screen.getByRole("searchbox"), {target: {value: "missing"}});
  expect(screen.getByText("No groups match the selected filters.")).toBeInTheDocument();

  fireEvent.change(screen.getByRole("combobox", {name: "Historical date range"}), {target: {value: "custom"}});
  expect(screen.getByRole("alert")).toHaveTextContent("Enter a valid start and end date");
  fireEvent.click(screen.getByText("Historical data diagnostics"));
  expect(screen.getByText(/Filtered counts are unavailable/)).toBeInTheDocument();
  expect(screen.getByText("Duplicates removed")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", {name: "Reset filters"}));
  expect(screen.getByRole("combobox", {name: "Minimum settled selections"})).toHaveValue("30");
  expect(screen.getByRole("combobox", {name: "Rows per page"})).toHaveValue("25");
});
