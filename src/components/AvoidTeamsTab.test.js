import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import AvoidTeamsTab from "./AvoidTeamsTab";
import { prepareDashboardHistory } from "../services/dashboardService";
import { buildDynamicAvoidList, mergeAvoidLists } from "../services/avoidListService";
import { fetchSheetData } from "../utils/fetchSheetData";

jest.mock("../utils/fetchSheetData", () => ({fetchSheetData: jest.fn()}));

const rows = (team = "Union", country = "ZA", count = 12) => Array.from({length: count}, (_, index) => ({
  DATE: `2026-10-${String(index + 1).padStart(2, "0")}`, COUNTRY: country, LEAGUE: "Premier",
  HOME_TEAM: team, AWAY_TEAM: `Rival ${index}`, HOME_SCORE: 2, AWAY_SCORE: 1, TEAM_INCLUDED: team,
  BET_TYPE: "Win", BET_SELECTION: "Home Win", RESULT: index < 6 ? "Loss" : "Win",
}));
const manual = [{TEAM_NAME: "Union", note: "Owner listing"}];

function Parent({initial, manualBlacklist = manual}) {
  const [bets, setBets] = useState(initial);
  const dynamicAvoidList = buildDynamicAvoidList(bets);
  return <AvoidTeamsTab bets={bets} history={prepareDashboardHistory(bets)} dynamicAvoidList={dynamicAvoidList}
    manualBlacklist={manualBlacklist} effectiveBlacklist={mergeAvoidLists(manualBlacklist, dynamicAvoidList)} onBetsRefresh={setBets} />;
}

afterEach(() => jest.resetAllMocks());

test("displays real sources, listing reasons and canonical ambiguity without synthetic pinned statistics", () => {
  render(<Parent initial={[...rows(), ...rows("Union", "GB", 5)]} />);
  const table = screen.getByRole("table", {name: "Active blacklist"});
  const pinned = within(table).getByRole("rowheader", {name: "FC Kairat Almaty"}).closest("tr");
  expect(pinned).not.toHaveTextContent("100%");
  expect(table).toHaveTextContent("dynamic, manual");
  fireEvent.click(within(table).getByRole("button", {name: "Show details for Union"}));
  expect(screen.getByText("Manual listing · Owner listing")).toBeInTheDocument();
  expect(screen.getByText(/At least 3 legacy matches/)).toBeInTheDocument();
  const identities = screen.getByRole("combobox", {name: "Inspect canonical historical identity"});
  fireEvent.change(identities, {target: {value: within(identities).getByRole("option", {name: "Union · ZA / Premier"}).value}});
  expect(screen.getByRole("table", {name: "Historical selection records"})).toHaveTextContent("Fixture score H–A");
  fireEvent.click(within(screen.getByRole("group", {name: "Selection history pagination"})).getByRole("button", {name: "Next"}));
  expect(screen.getByRole("table", {name: "Historical selection records"})).toHaveTextContent("2026-10-01");
  fireEvent.change(screen.getByRole("combobox", {name: "Source"}), {target: {value: "pinned"}});
  expect(within(table).queryByRole("rowheader", {name: "Union"})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", {name: "Reset filters"}));
  expect(screen.getByRole("combobox", {name: "Source"})).toHaveValue("");
});

test("filters historical evidence and restores the actual active list with missing geography", () => {
  render(<Parent initial={[...rows(), ...rows("Union", "GB", 5)]} />);
  fireEvent.click(screen.getByRole("button", {name: "Historical evidence", exact: true}));
  expect(screen.getByRole("table", {name: "Historical avoid evidence"})).toHaveTextContent("Matches active entry");
  const country = screen.getByRole("combobox", {name: "Country"});
  const league = screen.getByRole("combobox", {name: "League"});
  fireEvent.change(country, {target: {value: "za"}});
  fireEvent.change(league, {target: {value: within(league).getByRole("option", {name: "Premier"}).value}});
  fireEvent.change(country, {target: {value: "gb"}});
  expect(league).toHaveValue("");
  fireEvent.change(screen.getByRole("combobox", {name: "Minimum settled selections"}), {target: {value: "20"}});
  expect(screen.getByText(/at least 20 settled selections/)).toBeInTheDocument();
  fireEvent.change(screen.getByRole("combobox", {name: "Historical date range"}), {target: {value: "custom"}});
  expect(screen.getByRole("alert")).toHaveTextContent(/valid start and end/);
  fireEvent.click(screen.getByRole("button", {name: "Active list", exact: true}));
  expect(screen.getByRole("table", {name: "Active blacklist"})).toHaveTextContent("FC Kairat Almaty");
  fireEvent.click(screen.getByRole("button", {name: "Reset filters"}));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("reuses one guarded Sheet1 refresh and preserves results after failed and empty refreshes", async () => {
  let resolve;
  fetchSheetData.mockReturnValueOnce(new Promise(done => { resolve = done; }));
  render(<Parent initial={rows()} />);
  const refresh = screen.getByRole("button", {name: "Refresh from Sheet1"});
  fireEvent.click(refresh);
  fireEvent.click(refresh);
  expect(refresh).toBeDisabled();
  expect(fetchSheetData).toHaveBeenCalledTimes(1);
  expect(fetchSheetData).toHaveBeenCalledWith("Sheet1", {fallbackToDatabase: false});
  await act(async () => resolve(rows("Rovers")));
  expect(screen.getByRole("table", {name: "Active blacklist"})).toHaveTextContent("Rovers");
  const timestamp = screen.getByText(/Last refreshed/).textContent;
  for (const mock of [() => fetchSheetData.mockRejectedValueOnce(new Error("Unavailable")),
    () => fetchSheetData.mockResolvedValueOnce([])]) {
    mock();
    fireEvent.click(refresh);
    expect(await screen.findByRole("alert")).toHaveTextContent("Showing the previous historical snapshot");
    expect(screen.getByRole("table", {name: "Active blacklist"})).toHaveTextContent("Rovers");
    expect(screen.getByText(timestamp)).toBeInTheDocument();
  }
});

test("updates when manual data comes from the parent and shows an empty historical dataset separately", () => {
  const {rerender} = render(<Parent initial={[]} />);
  rerender(<Parent initial={[]} manualBlacklist={[{TEAM_NAME: "Changed"}]} />);
  expect(screen.getByRole("table", {name: "Active blacklist"})).toHaveTextContent("Changed");
  fireEvent.click(screen.getByRole("button", {name: "Historical evidence", exact: true}));
  expect(screen.getByText("No historical data is loaded.")).toBeInTheDocument();
});
