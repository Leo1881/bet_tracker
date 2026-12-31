import {render,screen,fireEvent,within} from "@testing-library/react";
import TeamRecord from "./TeamRecord";
import {indexBettingHistory} from "./CardBettingHistory";
import {prepareDashboardHistory} from "../services/dashboardService";

test("uses backed team for shared markets and AVOID, sorts and compares only sufficient samples",()=>{
  const rec={match:"Espanyol Barcelona vs FC Barcelona",home_team:"Espanyol Barcelona",away_team:"FC Barcelona",
    country:"Spain",league:"Liga",team_category:"Men",date:"2026-12-28",proposedSelection:{TEAM_INCLUDED:" FC Barcelona "},
    bestBet:{marketKey:"Over 1.5",recommendation:{bet:"OVER 1.5"}}};
  const avoid={...rec,match:"A vs B",home_team:"A",away_team:"B",proposedSelection:{TEAM_INCLUDED:"B"},
    bestBet:{recommendation:{bet:"AVOID"}}};
  const bet={HOME_TEAM:"Espanyol Barcelona",AWAY_TEAM:"FC Barcelona",TEAM_INCLUDED:"FC Barcelona",TEAM_CATEGORY:"Men",
    COUNTRY:"Spain",LEAGUE:"Liga",BET_TYPE:"Win",BET_SELECTION:"Away Win",RESULT:"Win"};
  const bets=Array.from({length:10},(_,i)=>({...bet,DATE:"2026-12-"+(10+i),RESULT:i?"Win":"Loss"}));
  bets.push({...bet,DATE:"2026-12-20",BET_TYPE:"Over/Under",BET_SELECTION:"Over 1.5"},
    {...bet,DATE:"2026-12-21",LEAGUE:"Cup"},{...bet,DATE:"2026-12-29"},
    {...bet,DATE:"2026-12-22",TEAM_CATEGORY:"Women"});
  const history=indexBettingHistory(prepareDashboardHistory(bets).selections);
  render(<TeamRecord recommendations={[rec,avoid]} history={history}/>);
  expect(screen.getByText("AVOID")).toBeTruthy();
  expect(screen.getByText("B")).toBeTruthy();
  const team=screen.getByText("FC Barcelona").closest("tr");
  expect(within(team).getByText("Best 90.0%")).toBeTruthy();
  expect(within(team).getByText("10W / 1L")).toBeTruthy();
  const engine=within(team).getByText("★ Engine").closest("td");
  expect(within(engine).getByText("Small sample")).toBeTruthy();
  expect(within(engine).getByText("1W / 0L")).toBeTruthy();
  fireEvent.click(screen.getByRole("button",{name:"Overall history"}));
  expect(screen.getByText("11W / 1L")).toBeTruthy();
  fireEvent.click(screen.getByRole("button",{name:"SW"}));
  expect(screen.getAllByRole("rowheader")[0].textContent).toMatch(/FC Barcelona/);
});
