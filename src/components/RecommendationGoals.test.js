import {render,screen,fireEvent} from "@testing-library/react";
import RecommendationGoals,{goalIndex,goalRow} from "./RecommendationGoals";

const rec={match:"A vs B",home_team:"A",away_team:"B",league:"Liga",country:"Spain",date:"2026-12-20",
  team_category:"Men",primary:{recommendation:{bet:"AVOID"}}};
const game=(day,home,away,x,y,extra={})=>({DATE:"2026-12-"+day,COUNTRY:"Spain",LEAGUE:"Liga",TEAM_CATEGORY:"Men",
  HOME_TEAM:home,AWAY_TEAM:away,HOME_SCORE:x,AWAY_SCORE:y,RESULT:"Win",...extra});
const history=[game(10,"A","B",2,1),game(10,"A","B",2,1),game(11,"A","C",0,0),
  game(12,"D","B",1,3),game(13,"B","A",0,8),game(14,"A","D",4,1,{LEAGUE:"Cup"}),
  game(15,"A","B",9,0,{TEAM_CATEGORY:"Women"}),game(16,"A","B",4,4,{RESULT:"Pending"}),
  game(17,"A","B",0,0),game(17,"A","B",1,0),game(20,"A","B",3,3),game(21,"A","B",9,9)];
const index=goalIndex(history);
test("uses prior confirmed venue games with distinct fixture weighting",()=>{
  const [home,away]=goalRow(rec,index,true,true).teams;
  expect(home).toMatchObject({team:"A",gf:1,ga:0.5,scored:0.5,twice:0.5,three:0,cleanSheet:0.5});
  expect(away).toMatchObject({team:"B",gf:2,ga:1.5,scored:1,twice:0.5,three:0.5,cleanSheet:0});
  expect(goalRow(rec,index,true,true)).toMatchObject({homeCount:2,awayCount:2,homeGF:1,homeGA:0.5,awayGF:2,awayGA:1.5,
    combined:3,total:3,over15:2/3,over25:2/3,over35:1/3,btts:2/3});
  expect(goalRow(rec,index,false,true).total).toBe(4);
  expect(goalRow(rec,index,false,false).total).toBe(5);
});
test("missing and zero are distinct",()=>{
  expect(goalRow({...rec,away_team:"Unknown"},index,true,true)).toMatchObject({homeGF:1,awayGF:null,combined:null,btts:null});
  expect(goalRow(rec,goalIndex([game(10,"A","B",0,0)]),true,true)).toMatchObject({combined:0,btts:0,over15:0});
});
test("filters include AVOIDs and sorting follows the displayed venue averages",()=>{
  const second={...rec,match:"D vs B",home_team:"D",primary:{recommendation:{bet:"X2"}}};
  render(<RecommendationGoals recommendations={[rec,second]} history={[...history,game(18,"D","E",3,0)]}/>);
  const click=name=>fireEvent.click(screen.getByRole("button",{name}));
  expect(screen.queryByText("Hybrid 10")).toBeNull();
  expect(screen.queryByText("AVOID")).toBeNull();
  expect(screen.getByText("Scored 2+")).toBeTruthy();
  expect(screen.getByText(/Away vs D/)).toBeTruthy();
  click("Fixtures");
  expect(screen.queryByText("X2")).toBeNull();
  click("Home GF");
  expect(screen.getAllByRole("rowheader")[0].textContent).toMatch(/D vs B/);
  click(/Home GF/);
  expect(screen.getAllByRole("rowheader")[0].textContent).toMatch(/A vs B/);
  click("Over 1.5 ≥ 80%");
  expect(screen.getByText("D vs B")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Minimum games per team"),{target:{value:"3"}});
  expect(screen.getByText("No fixtures match these filters.")).toBeTruthy();
});
test("highlights only perfect scoring rates in both views",()=>{
  render(<RecommendationGoals recommendations={[rec]} history={[game(10,"A","B",2,1),game(11,"A","B",1,1)]}/>);
  function check(){
    for (const item of screen.getAllByText("100.0%")) expect(item.classList.contains("text-green-300")).toBe(true);
    for (const item of screen.getAllByText("50.0%")) expect(item.classList.contains("text-green-300")).toBe(false);
  }
  check();
  fireEvent.click(screen.getByRole("button",{name:"Fixtures"}));
  check();
});
