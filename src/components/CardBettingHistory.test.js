import {render,screen,fireEvent,within} from "@testing-library/react";
import {prepareDashboardHistory} from "../services/dashboardService";
import CardBettingHistory,{indexBettingHistory} from "./CardBettingHistory";

const rec={home_team:"Everton",away_team:"City",date:"2026-12-29",team_category:"Men",country:"England",league:"Premier"};
function bet(day,extra={}) {
  return {DATE:"2026-12-"+day,COUNTRY:"England",LEAGUE:"Premier",TEAM_CATEGORY:"Men",
    HOME_TEAM:"Everton",AWAY_TEAM:"City",BET_TYPE:"Win",BET_SELECTION:"Away Win",RESULT:"Win",...extra};
}
const rows=[bet(10),bet(10),bet(11,{RESULT:"Loss",LEAGUE:"Cup"}),bet(12,{RESULT:"Pending"}),
  bet(13,{TEAM_CATEGORY:"Women",HOME_TEAM:"Other"}),bet(29),bet(30),bet(14,{BET_SELECTION:"Home Win"}),
  bet(15,{BET_TYPE:"Double Chance",BET_SELECTION:"X 2"}),bet(16,{TEAM_INCLUDED:"City",BET_TYPE:"Double Chance",BET_SELECTION:"1 2"}),
  bet(17,{TEAM_INCLUDED:"City",BET_TYPE:"Over/Under",BET_SELECTION:"Over 1.5"}),bet(18,{TEAM_INCLUDED:"City",BET_TYPE:"Over/Under",BET_SELECTION:"Over 2.5"})];
const history=indexBettingHistory(prepareDashboardHistory(rows).selections);

test("straight win record excludes duplicates, opponents, other categories, pending and non-prior bets",()=>{
  render(<CardBettingHistory rec={rec} history={history} card={{marketKey:"SW",teamForBet:"City"}}/>);
  expect(screen.getByText(/1W \/ 1L · 50.0%/)).toBeTruthy();
  fireEvent.click(screen.getByText("Overall history"));
  const table=within(screen.getByRole("table",{name:"Overall history"}));
  for (const name of ["Double Chance","Double Chance 12","Over 1.5","Over 2.5"]) expect(table.getByText(name)).toBeTruthy();
  expect(table.getByText("★ Straight Win")).toBeTruthy();
  fireEvent.click(screen.getByText("Same league history"));
  const league=within(screen.getByRole("table",{name:"Same league history"}));
  expect(within(league.getByText("★ Straight Win").closest("tr")).getByText("100.0%")).toBeTruthy();
});
test("X2 shows away team, shared markets show both teams",()=>{
  const {rerender}=render(<CardBettingHistory rec={rec} history={history} card={{marketKey:"X2"}}/>);
  expect(screen.queryByText("Everton")).toBeNull();
  expect(screen.getByText(/Double Chance · 1W/)).toBeTruthy();
  rerender(<CardBettingHistory rec={rec} history={history} card={{marketKey:"Over 1.5"}}/>);
  expect(screen.getAllByText(/Over 1.5 · 1W/)).toHaveLength(1);
  expect(screen.getByText("Everton")).toBeTruthy();
});

test("personal history follows FC Barcelona and excludes opponent and unattributed totals",()=>{
  const fixture={...rec,home_team:"Espanyol Barcelona",away_team:"FC Barcelona",
    proposedSelection:{TEAM_INCLUDED:"FC Barcelona"}};
  const bets=["FC Barcelona","Espanyol Barcelona","Over 1.5"].map((team,i)=>bet(10+i,{
    HOME_TEAM:fixture.home_team,AWAY_TEAM:fixture.away_team,TEAM_INCLUDED:team,
    BET_TYPE:"Over/Under",BET_SELECTION:"Over 1.5",RESULT:i?"Loss":"Win"}));
  const index=indexBettingHistory(prepareDashboardHistory(bets).selections);
  render(<CardBettingHistory rec={fixture} history={index} card={{marketKey:"Over 1.5"}}/>);
  expect(screen.queryByText("Espanyol Barcelona")).toBeNull();
  expect(screen.getByText("FC Barcelona")).toBeTruthy();
  expect(screen.getByText(/Over 1.5 · 1W \/ 0L/)).toBeTruthy();
});
