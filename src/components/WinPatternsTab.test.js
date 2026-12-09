import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { prepareDashboardHistory } from "../services/dashboardService";
import { fetchSheetData } from "../utils/fetchSheetData";
import WinPatternsTab from "./WinPatternsTab";

jest.mock("../utils/fetchSheetData", () => ({fetchSheetData: jest.fn()}));

function rows(team = "United", count = 12, overrides = {}) {
  return Array.from({length: count}, (_, index) => ({
    DATE: `2026-10-${String(index + 1).padStart(2, "0")}`, BET_ID: "2026/10/01 - 1",
    COUNTRY: "ZA", LEAGUE: "Premier", HOME_TEAM: team, AWAY_TEAM: "City",
    HOME_SCORE: 0, AWAY_SCORE: 1, BET_TYPE: "Win", BET_SELECTION: "Home Win", ODDS1: "1.60", ODDS2: "4.10",
    RESULT: index < 8 ? "Loss" : "Win", REASON: index < 8 ? "Late goal" : "", ...overrides,
  }));
}

const tab = (bets, onBetsRefresh = jest.fn()) =>
  <WinPatternsTab bets={bets} history={prepareDashboardHistory(bets)} onBetsRefresh={onBetsRefresh} />;

function Parent({initial}) {
  const [bets, setBets] = useState(initial);
  return tab(bets, setBets);
}

afterEach(() => jest.resetAllMocks());

test("loads from parent history, displays automatic updates, and expands verified selection details", () => {
  const {rerender} = render(tab([]));
  expect(screen.getByText("No historical data is loaded.")).toBeInTheDocument();
  rerender(tab(rows()));
  expect(screen.getByRole("table", {name: "Win Patterns results"})).toHaveTextContent("33.3%");
  const heading = screen.getByRole("button", {name: "Show details for Straight Win — Home"});
  fireEvent.click(heading);
  expect(screen.getByRole("table", {name: "Historical selection records"})).toHaveTextContent("Home 1.6 · Away 4.1");
  expect(screen.getByRole("table", {name: "Historical selection records"})).toHaveTextContent("0–1");
  fireEvent.click(within(screen.getByRole("group", {name: "Selection history pagination"})).getByRole("button", {name: "Next"}));
  expect(screen.getByRole("table", {name: "Historical selection records"})).toHaveTextContent("2026-10-01");
  expect(within(screen.getByRole("table", {name: "Win Patterns results"})).getByRole("table", {name: "Recent settled selections"})).toHaveTextContent("Last 20");

  const view = screen.getByRole("combobox", {name: "Report view"});
  fireEvent.change(view, {target: {value: "recipes"}});
  expect(screen.getByRole("table", {name: "Win Patterns results"})).toHaveTextContent("Home · Straight-win side odds · 1.40 to below 1.70");
  expect(screen.getByRole("button", {name: "Overall lift"})).toBeInTheDocument();
  expect(screen.getByText(/Usable odds · 12 of 12/)).toBeInTheDocument();
  fireEvent.click(screen.getByText("Odds coverage by exact market", {selector: "summary"}));
  expect(screen.getByRole("table", {name: "Odds coverage by exact market"})).toHaveTextContent("100.0%");
});

test("combines filters, validates dates and resets group qualification, sorting and pagination", () => {
  const historical = Array.from({length: 26}, (_, index) =>
    rows("United", 3, {BET_TYPE: `Over ${index + 0.5}`, BET_SELECTION: `Over ${index + 0.5}`}),
  ).flat();
  historical.push(...rows("United", 3, {COUNTRY: "GB", LEAGUE: "Other"}));
  render(tab(historical));
  expect(screen.getByText("No groups meet the minimum of 10 settled selections.")).toBeInTheDocument();
  fireEvent.change(screen.getByRole("combobox", {name: "Minimum settled selections"}), {target: {value: "3"}});
  fireEvent.click(within(screen.getByRole("group", {name: "Win Patterns pagination"})).getByRole("button", {name: "Next"}));
  expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", {name: "Group", exact: true}));
  expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();
  const country = screen.getByRole("combobox", {name: "Country"});
  const competition = screen.getByRole("combobox", {name: "Competition"});
  fireEvent.change(country, {target: {value: "za"}});
  fireEvent.change(competition, {target: {value: within(competition).getByRole("option", {name: "Premier · ZA"}).value}});
  fireEvent.change(country, {target: {value: "gb"}});
  expect(competition).toHaveValue("");
  fireEvent.change(screen.getByRole("combobox", {name: "Venue"}), {target: {value: "away"}});
  expect(screen.getByText("No historical selections match the filters.")).toBeInTheDocument();
  fireEvent.change(screen.getByRole("combobox", {name: "Historical date range"}), {target: {value: "custom"}});
  expect(screen.getByRole("alert")).toHaveTextContent("Enter a valid start and end date");
  fireEvent.click(screen.getByRole("button", {name: "Reset filters"}));
  expect(screen.getByRole("combobox", {name: "Minimum settled selections"})).toHaveValue("10");
  expect(screen.getByRole("combobox", {name: "Venue"})).toHaveValue("overall");
});

test("refreshes with the parent update, guards concurrent requests and retains results on failure or invalid data", async () => {
  let finish;
  fetchSheetData.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  render(<Parent initial={rows()} />);
  const refresh = screen.getByRole("button", {name: "Refresh from Sheet1"});
  fireEvent.click(refresh);
  fireEvent.click(refresh);
  expect(refresh).toBeDisabled();
  expect(fetchSheetData).toHaveBeenCalledTimes(1);
  expect(fetchSheetData).toHaveBeenCalledWith("Sheet1", {fallbackToDatabase: false});
  await act(async () => finish(rows("Rovers")));
  const refreshed = screen.getByText(/Last refreshed/).textContent;
  fireEvent.change(screen.getByRole("combobox", {name: "Report view"}), {target: {value: "teams"}});
  expect(screen.getByRole("table", {name: "Win Patterns results"})).toHaveTextContent("Rovers");
  for (const mock of [() => fetchSheetData.mockRejectedValueOnce(new Error("Sheets unavailable")), () => fetchSheetData.mockResolvedValueOnce([])]) {
    mock();
    fireEvent.click(refresh);
    expect(await screen.findByRole("alert")).toHaveTextContent("Showing the previous historical snapshot.");
    expect(screen.getByText(refreshed)).toBeInTheDocument();
    expect(screen.getByRole("table", {name: "Win Patterns results"})).toHaveTextContent("Rovers");
  }
});

test("ignores a refresh from a previous visit to Win Patterns", async () => {
  function SwitchableParent() {
    const [bets, setBets] = useState(() => rows());
    const [visible, setVisible] = useState(true);
    return <>
      <button type="button" onClick={() => setVisible(value => !value)}>Switch tab</button>
      <output aria-label="Current snapshot">{bets[0].HOME_TEAM}</output>
      {visible && tab(bets, setBets)}
    </>;
  }

  let finishOlder;
  fetchSheetData.mockImplementationOnce(() => new Promise(resolve => { finishOlder = resolve; }));
  fetchSheetData.mockResolvedValueOnce(rows("Rovers"));

  render(<SwitchableParent />);
  fireEvent.click(screen.getByRole("button", {name: "Refresh from Sheet1"}));
  fireEvent.click(screen.getByRole("button", {name: "Switch tab"}));
  fireEvent.click(screen.getByRole("button", {name: "Switch tab"}));
  fireEvent.click(screen.getByRole("button", {name: "Refresh from Sheet1"}));
  await screen.findByText("Rovers");

  await act(async () => finishOlder(rows("Albion")));
  expect(screen.getByRole("status", {name: "Current snapshot"})).toHaveTextContent("Rovers");
});
