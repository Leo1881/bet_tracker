import {render,screen,fireEvent} from "@testing-library/react";
import HighScoringTeams from "./HighScoringTeams";

const fixture={home_team:"A",away_team:"B",country:"Spain",league:"Liga",team_category:"Men",date:"2026-12-20"};
const history=[2,4,2,3,2,5].map((goals,i)=>({
  DATE:"2026-12-"+(10+i), COUNTRY:"Spain",LEAGUE:"Liga",TEAM_CATEGORY:"Men",
  HOME_TEAM:"A",AWAY_TEAM:"B",HOME_SCORE:goals,AWAY_SCORE:2,RESULT:"Win",
}));
const change=(name,value)=>fireEvent.change(screen.getByLabelText(name),{target:{value}});

test("shows both sides with newest goals first, opponent history and perfect rates",()=>{
  render(<HighScoringTeams recommendations={[fixture]} history={[...history,history[0],
    {...history[0],DATE:fixture.date,HOME_SCORE:9},{...history[0],COUNTRY:"Other",HOME_SCORE:9}]}/>);
  expect(screen.getAllByRole("rowheader")[0].textContent).toBe("AMen");
  expect(screen.getByText("5 · 2 · 3 · 2 · 4")).toBeTruthy();
  expect(screen.getAllByText("6 games")).toHaveLength(2);
  expect(screen.getAllByText("100.0%")[0].classList.contains("text-green-300")).toBe(true);
  fireEvent.click(screen.getByRole("button",{name:/Avg scored/}));
  expect(screen.getAllByRole("rowheader")[0].textContent).toBe("BMen");
  change("Average goals scored","2.5");
  expect(screen.getAllByRole("rowheader")).toHaveLength(1);
  change("Average goals scored","3");
  expect(screen.getAllByRole("rowheader")).toHaveLength(1);
  change("Average goals scored","3.5");
  expect(screen.queryByRole("rowheader")).toBeNull();
});
test("minimum defaults to five and venue, league and overall scopes are distinct",()=>{
  render(<HighScoringTeams recommendations={[{...fixture,away_team:"C"}]} history={[
    ...history.slice(0,4), {...history[4],HOME_TEAM:"B",AWAY_TEAM:"A"},
    {...history[5],LEAGUE:"Cup"}]}/>);
  expect(screen.queryByRole("rowheader")).toBeNull();
  change("Minimum games","4");
  expect(screen.getByText("0 games")).toBeTruthy();
  change("History","league");
  expect(screen.getByText("2 · 3 · 2 · 4 · 2")).toBeTruthy();
  change("History","overall");
  expect(screen.getByText("5 · 2 · 3 · 2 · 4")).toBeTruthy();
});
