import {fireEvent, render, screen, within} from "@testing-library/react";
import {prepareDashboardHistory} from "../services/dashboardService";
import QuickLookupTab from "./QuickLookupTab";

const base = {
  DATE: "2026-10-01", BET_ID: "2026/10/01 - 1", COUNTRY: "Netherlands", LEAGUE: "Eredivisie",
  HOME_TEAM: "PSV", AWAY_TEAM: "City", BET_TYPE: "Win", BET_SELECTION: "Home Win", RESULT: "Win",
};

test("suggests stored names by competition and reconciles pick outcomes with distinct fixtures", () => {
  const rows = [
    base,
    {...base, BET_ID: "2026/10/01 - 2"},
    {...base, BET_TYPE: "Double Chance", BET_SELECTION: "12", RESULT: "Loss"},
    {...base, BET_TYPE: "Double Chance", BET_SELECTION: "1X", RESULT: "Win"},
    {...base, BET_TYPE: "Over 2.5", BET_SELECTION: "Over 2.5", RESULT: "Pending"},
    {...base, BET_SELECTION: "Away Win", RESULT: "Loss"},
    {...base, LEAGUE: "Cup", RESULT: "Loss"},
  ];
  const {selections} = prepareDashboardHistory(rows);
  render(<QuickLookupTab selections={selections} />);
  const input = screen.getByRole("searchbox", {name: "Team name"});
  fireEvent.change(input, {target: {value: "ps"}});
  expect(screen.getByRole("button", {name: "PSV (Cup, Netherlands)"})).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", {name: "PSV (Eredivisie, Netherlands)"}));
  const result = screen.getByRole("region", {name: "PSV (Eredivisie, Netherlands)"});
  expect(within(result).getAllByRole("definition").map(node => node.textContent)).toEqual(["1", "3", "2", "1", "66.7%"]);
  const marketTable = within(result).getByRole("table", {name: "Record by market"});
  expect(within(marketTable).getByRole("row", {name: "Double Chance — 12 1 0 1 1 0.0%"})).toBeInTheDocument();
  expect(within(marketTable).getByRole("row", {name: "Double Chance — 1X 1 1 0 1 100.0%"})).toBeInTheDocument();
  expect(within(marketTable).queryByText("Straight Win — Away")).not.toBeInTheDocument();
});

test("shows teams with fixture history and no attributed picks without a zero percent rate", () => {
  const {selections} = prepareDashboardHistory([base]);
  render(<QuickLookupTab selections={selections} />);
  fireEvent.change(screen.getByRole("searchbox"), {target: {value: "city"}});
  fireEvent.click(screen.getByRole("button", {name: "City (Eredivisie, Netherlands)"}));
  expect(screen.getByText("No settled picks could be attributed to this team in this competition.")).toBeInTheDocument();
  expect(screen.getByText("—")).toBeInTheDocument();
});
