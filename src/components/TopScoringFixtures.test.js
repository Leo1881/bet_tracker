import {render,screen,fireEvent} from "@testing-library/react";
import TopScoringFixtures from "./TopScoringFixtures";

const fixture={home_team:"A",away_team:"B",match:"A vs B",date:"2026-12-20",country:"Spain",league:"Liga",team_category:"Men"};
const other={...fixture,home_team:"C",away_team:"D",match:"C vs D"};
const games=(rec,scores)=>scores.map((n,i)=>({
  DATE:"2026-12-"+(10+i),COUNTRY:"Spain",LEAGUE:"Liga",TEAM_CATEGORY:"Men",
  HOME_TEAM:rec.home_team,AWAY_TEAM:rec.away_team,HOME_SCORE:n,AWAY_SCORE:1,RESULT:"Win",
}));
const history=[...games(fixture,[0,2,3,4,5]),...games(other,[2,2,2,2,2])];
const rows=()=>screen.getAllByRole("row").slice(1);
const select=(name,value)=>fireEvent.change(screen.getByLabelText(name),{target:{value}});

test("ranks by scoring or consistency with unique prior games and stable column sorting",()=>{
  render(<TopScoringFixtures fixtures={[fixture,other]} history={[...history,history[0]]}/>);
  expect(rows()[0].textContent).toContain("A vs B");
  expect(screen.getByText("5 · 4 · 3 · 2 · 0")).toBeTruthy();
  expect(rows()[0].cells[5].textContent).toBe("80.0%4/5");
  expect(screen.getAllByText("100.0%")[0].className).toContain("text-green");
  for(const key of ["over15","over25"]) {
    select("Rank by",key);
    expect(rows()[0].textContent).toContain("C vs D");
  }
  fireEvent.click(screen.getByRole("button",{name:"Fixture"}));
  expect(rows()[0].cells[0].textContent).toBe("2");
  select("Minimum Over 2.5","90");
  expect(rows()).toHaveLength(1);
  select("Minimum combined","3.5");
  expect(screen.queryByRole("table")).toBeNull();
});
test("requires history on both sides and honours scope and minimum",()=>{
  const data=history.slice(0,5);
  render(<TopScoringFixtures fixtures={[fixture,{...fixture,away_team:"Unknown",match:"A vs Unknown"}]}
    history={[...data.slice(0,4),{...data[4],LEAGUE:"Cup"}]}/>);
  expect(screen.queryByRole("table")).toBeNull();
  select("History","overall");
  expect(rows()).toHaveLength(1);
  select("History","league");
  select("Minimum games per team","4");
  expect(rows()).toHaveLength(1);
  select("Minimum Over 1.5","80");
  expect(screen.queryByRole("table")).toBeNull();
});
test("repeated fixture names cannot expand the highlighted group",()=>{
  render(<TopScoringFixtures fixtures={Array.from({length:23},(_,i)=>({...fixture,date:"2027-01-"+String(1+i).padStart(2,"0")}))} history={history}/>);
  expect(rows()).toHaveLength(22);
  fireEvent.click(screen.getByLabelText("Top 22 only"));
  expect(rows()).toHaveLength(23);
  expect(rows().filter(row=>row.className.includes("bg-green"))).toHaveLength(22);
});
