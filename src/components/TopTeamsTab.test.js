import { fireEvent, render, screen, within } from "@testing-library/react";
import TopTeamsTab from "./TopTeamsTab";
import { prepareDashboardHistory } from "../services/dashboardService";

function fixtureRows() {
  return ["ZA", "GB"].flatMap(country => Array.from({length: 30}, (_, index) => ({
    DATE: `2026-10-${String(index + 1).padStart(2, "0")}`,
    COUNTRY: country, LEAGUE: country === "ZA" ? "Premier" : "National",
    HOME_TEAM: country === "ZA" ? "United" : "Rovers", AWAY_TEAM: "City",
    BET_TYPE: "Over 2.5", BET_SELECTION: "Over 2.5", RESULT: index < 10 ? "Loss" : "Win",
  })));
}

test("filters, restores defaults, and lazily renders venue and recent market details", () => {
  const {selections} = prepareDashboardHistory(fixtureRows());
  render(<TopTeamsTab selections={selections} blacklist={[{TEAM_NAME: "United", REASON: "Owner review"}]} />);
  const status = screen.getByRole("status");
  expect(status).toHaveTextContent("3 qualifying of 4 matching teams");
  expect(screen.queryByText(/Last 50 ·/)).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("checkbox", {name: "Show blacklisted teams"}));
  expect(status).toHaveTextContent("4 qualifying of 4 matching teams");
  expect(screen.getByText("Blacklisted · Owner review")).toBeInTheDocument();
  fireEvent.change(screen.getByRole("combobox", {name: "Country"}), {target: {value: "za"}});
  fireEvent.change(screen.getByRole("combobox", {name: "League"}), {target: {value: "premier"}});
  fireEvent.change(screen.getByRole("searchbox", {name: "Team search"}), {target: {value: "UNiTeD"}});
  expect(status).toHaveTextContent("1 qualifying of 1 matching teams");
  fireEvent.click(screen.getByRole("button", {name: "Show market details for United, Premier, ZA"}));
  const home = screen.getByRole("region", {name: "Over 2.5, Home"});
  expect(within(home).getByText("30 fixtures · 30 settled · 20 W / 10 L")).toBeInTheDocument();
  expect(within(home).getByText("Last 50 · 66.7% · 20 W / 10 L · 30 settled")).toBeInTheDocument();
  expect(within(screen.getByRole("region", {name: "Over 2.5, Away"})).getByText(/Insufficient sample/)).toBeInTheDocument();

  fireEvent.change(screen.getByRole("combobox", {name: "Country"}), {target: {value: "gb"}});
  expect(screen.getByRole("combobox", {name: "League"})).toHaveValue("");
  expect(screen.queryByRole("option", {name: "Premier"})).not.toBeInTheDocument();
  expect(screen.getByText("No teams match the selected filters.")).toBeInTheDocument();
  fireEvent.change(screen.getByRole("combobox", {name: "Ranking limit"}), {target: {value: "20"}});
  fireEvent.click(screen.getByRole("button", {name: "Reset to default ranking"}));
  expect(screen.getByRole("combobox", {name: "Ranking limit"})).toHaveValue("60");
  fireEvent.click(screen.getByRole("button", {name: "Reset filters"}));
  expect(status).toHaveTextContent("3 qualifying of 4 matching teams");
  expect(screen.getByRole("checkbox", {name: "Show blacklisted teams"})).not.toBeChecked();
  expect(screen.getByText("0 active filters")).toBeInTheDocument();
});
