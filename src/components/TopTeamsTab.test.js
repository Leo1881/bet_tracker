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

test("shows qualification reasons, applies all sample options, and resets the minimum to ten", () => {
  const day = (month, index) => new Date(Date.UTC(2026, month, index + 1)).toISOString().slice(0, 10);
  const rows = [
    ["Small", 9, i => day(10, i)],
    ["Old", 10, i => day(5, i)],
    ["Undated", 10, () => "unresolved"],
    ["Listed", 10, i => day(10, i)],
    ["Current", 10, i => day(10, i)],
  ].flatMap(([name, count, date]) => Array.from({length: count}, (_, index) => ({
    DATE: date(index), COUNTRY: "ZA", LEAGUE: "Premier",
    HOME_TEAM: name, AWAY_TEAM: "City", BET_TYPE: "Win", BET_SELECTION: "Home Win", RESULT: "Win",
  })));
  render(<TopTeamsTab selections={prepareDashboardHistory(rows).selections} blacklist={[{TEAM_NAME: "Listed"}]} />);

  const threshold = screen.getByRole("combobox", {name: "Minimum settled sample"});
  expect(threshold).toHaveValue("10");
  expect(within(threshold).getAllByRole("option").map(option => option.value)).toEqual(["5", "10", "15", "20", "30", "50", "100"]);
  const exclusions = within(screen.getByRole("group", {name: "Qualification exclusions"}));
  for (const reason of ["Insufficient sample", "Outside activity window", "Missing dated evidence", "Blacklisted"]) {
    expect(exclusions.getByText(reason).nextElementSibling).toHaveTextContent(/^1$/);
  }
  expect(screen.getByText("Small sample")).toBeInTheDocument();

  fireEvent.change(threshold, {target: {value: "30"}});
  expect(screen.getByText(/No matching teams qualify/)).toBeInTheDocument();
  expect(exclusions.getByText(/Requires at least 30 settled selections/)).toBeInTheDocument();
  expect(exclusions.getByText("Insufficient sample").nextElementSibling).toHaveTextContent(/^5$/);
  expect(exclusions.getByText("Blacklisted").nextElementSibling).toHaveTextContent(/^0$/);

  fireEvent.change(threshold, {target: {value: "5"}});
  expect(screen.getByText("Very small sample")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", {name: "Reset filters"}));
  expect(threshold).toHaveValue("10");
  expect(screen.getByRole("combobox", {name: "Activity window"})).toHaveValue("90");
  expect(screen.getByRole("status")).toHaveTextContent("1 qualifying of 5 matching teams");
});

test("shows moderate and larger samples alongside the settled counts", () => {
  const rows = fixtureRows().filter(row => row.COUNTRY === "GB" || Number(row.DATE.slice(-2)) <= 20);
  render(<TopTeamsTab selections={prepareDashboardHistory(rows).selections} blacklist={[]} />);
  expect(screen.getAllByText("Moderate sample")).toHaveLength(2);
  expect(screen.getAllByText("Larger sample")).toHaveLength(2);
});
