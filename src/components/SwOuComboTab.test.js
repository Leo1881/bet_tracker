import { useState } from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import SwOuComboTab from "./SwOuComboTab";
import { prepareDashboardHistory } from "../services/dashboardService";
import { fetchSheetData } from "../utils/fetchSheetData";

jest.mock("../utils/fetchSheetData", () => ({fetchSheetData: jest.fn()}));

function fixtures(name, {separate = false, country = "ZA"} = {}) {
  const date = day => `2026-10-${String(day).padStart(2, "0")}`;
  return Array.from({length: 6}, (_, i) => {
    const row = {DATE: date(i + 1), COUNTRY: country, LEAGUE: country === "ZA" ? "Premier" : "Other",
      HOME_TEAM: name, AWAY_TEAM: "City", RESULT: "Win"};
    return [
      {...row, BET_TYPE: "Win", BET_SELECTION: "Home Win"},
      {...row, BET_TYPE: "Double Chance", BET_SELECTION: "1X"},
      {...row, DATE: date(i + (separate ? 10 : 1)), BET_TYPE: "Over 2.5", BET_SELECTION: "Over 2.5"},
      {...row, DATE: date(i + (separate ? 10 : 1)), BET_TYPE: "Under 3.5", BET_SELECTION: "Under 3.5"},
    ];
  }).flat();
}

function Harness({initial}) {
  const [rows, setRows] = useState(initial);
  return <SwOuComboTab history={prepareDashboardHistory(rows)} onBetsRefresh={setRows} />;
}

afterEach(() => jest.resetAllMocks());

test("distinguishes unmatched evidence, opens alternate venue pairs and resets the filters", () => {
  render(<Harness initial={fixtures("United", {separate: true})} />);
  expect(screen.getByText("No matched fixture evidence")).toBeInTheDocument();
  expect(screen.getByText(/Insufficient joint evidence/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", {name: /Show combo details for United/}));
  expect(screen.getByRole("region", {name: "Straight Win — Home + Under 3.5, Away"})).toBeInTheDocument();
  const view = screen.getByRole("combobox", {name: "Ranking view"});
  fireEvent.change(view, {target: {value: "joint"}});
  expect(screen.getByText(/1 outside joint requirements/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", {name: "View individual market evidence"}));
  expect(view).toHaveValue("individual");
  fireEvent.change(screen.getByRole("combobox", {name: "Minimum goals sample"}), {target: {value: "10"}});
  expect(screen.getByText(/1 outside individual requirements/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", {name: "Reset filters"}));
  expect(screen.getByRole("combobox", {name: "Minimum goals sample"})).toHaveValue("6");
  expect(screen.getByRole("combobox", {name: "Activity window"})).toHaveValue("");
  expect(screen.getByRole("table", {name: "Combo rankings"})).toBeInTheDocument();
});

test("refreshes both modes from one Sheet1 snapshot and retains results and timestamp on a failed attempt", async () => {
  let finish;
  fetchSheetData.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  render(<Harness initial={fixtures("United")} />);
  const mode = screen.getByRole("combobox", {name: "Combo mode"});
  fireEvent.click(screen.getByRole("button", {name: "Refresh from Sheet1"}));
  expect(screen.getByRole("button", {name: "Refreshing Sheet1…"})).toBeDisabled();
  fireEvent.change(mode, {target: {value: "DC"}});
  await act(async () => finish(fixtures("Rovers")));
  expect(fetchSheetData).toHaveBeenCalledWith("Sheet1", {fallbackToDatabase: false});
  expect(within(screen.getByRole("table")).getByText("Double Chance — 1X")).toBeInTheDocument();
  expect(within(screen.getByRole("table")).getByText("Rovers")).toBeInTheDocument();
  const refreshed = screen.getByText(/Last refreshed/).textContent;
  fireEvent.change(mode, {target: {value: "SW"}});
  expect(within(screen.getByRole("table")).getByText("Rovers")).toBeInTheDocument();

  fetchSheetData.mockRejectedValueOnce(new Error("Sheets request failed"));
  fireEvent.click(screen.getByRole("button", {name: "Refresh from Sheet1"}));
  expect(await screen.findByRole("alert")).toHaveTextContent("Showing the previous historical results");
  expect(screen.getByText(refreshed)).toBeInTheDocument();
  expect(within(screen.getByRole("table")).getByText("Rovers")).toBeInTheDocument();
});

test("distinguishes missing history, dependent league choices and filters without matches", () => {
  const {rerender} = render(<Harness key="empty" initial={[]} />);
  expect(screen.getByText(/No historical data is loaded/)).toBeInTheDocument();
  rerender(<Harness key="with-data" initial={[...fixtures("United"), ...fixtures("Rovers", {country: "GB"})]} />);
  const country = screen.getByRole("combobox", {name: "Country"});
  const league = screen.getByRole("combobox", {name: "League"});
  expect(league).toBeDisabled();
  fireEvent.change(country, {target: {value: "za"}});
  fireEvent.change(league, {target: {value: "premier"}});
  fireEvent.change(country, {target: {value: "gb"}});
  expect(league).toHaveValue("");
  expect(within(league).queryByRole("option", {name: "Premier"})).not.toBeInTheDocument();
  fireEvent.change(screen.getByRole("searchbox", {name: "Team search"}), {target: {value: "none"}});
  expect(screen.getByText(/No teams have both market types/)).toBeInTheDocument();
});
