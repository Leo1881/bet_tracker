import {render,screen,fireEvent} from "@testing-library/react";
import PredictionAccuracyTab, {MissedOpportunities} from "./PredictionAccuracyTab";

test("shows the user's missed pick, settlement, reason and both breakdowns",()=>{
  const stats={correct:1,incorrect:1,total:2,accuracy:50,pending:1,push:0,unscorable:0};
  render(<MissedOpportunities data={{...stats,settled:5,recommended:3,avoids:3,
    markets:[{...stats,name:"X2"}],engines:[{...stats,name:"v6"}],
    missed:[{id:1,home:"AL Arabi",away:"Al Hussein Irbid",score:[2,3],label:"X 2",engine:"v6",reason:"Below minimum"}]}}/>);
  for (const label of ["AL Arabi vs Al Hussein Irbid","X 2","2–3","Below minimum","50.0% (1/2)","60.0% (3/5)"]) {
    expect(screen.getByText(label)).toBeTruthy();
  }
  expect(screen.getAllByRole("table")).toHaveLength(3);
});

test("switches reports without refetching and pages missed fixtures ten at a time", async()=>{
  const previous=global.fetch;
  const stats={correct:11,incorrect:0,total:11,accuracy:100,pending:0,push:0,unscorable:0,byMarket:{}};
  const opportunities={...stats,settled:22,recommended:11,avoids:11,markets:[],engines:[],
    missed:Array.from({length:11},(_,id)=>({id,home:"Team "+id,away:"City",score:[2,1],engine:"v6"}))};
  const report={primary:stats,secondary:stats,tertiary:stats,bestBet:stats,ai:stats,
    markets:[],engines:[],pairs:{},fixtureCount:0,opportunities};
  global.fetch=jest.fn(async()=>({ok:true,json:async()=>report}));
  try {
    render(<PredictionAccuracyTab/>);
    await screen.findByText("Primary recommendation accuracy");
    const click=name=>fireEvent.click(screen.getByRole("button",{name}));
    click("Performance");
    expect(screen.getByText("Accuracy by pick type")).toBeTruthy();
    click("Missed Opportunities");
    expect(screen.getAllByText(/Team \d+ vs City/)).toHaveLength(10);
    click("Next");
    expect(screen.getByText("Team 10 vs City")).toBeTruthy();
    expect(screen.getAllByText(/Team \d+ vs City/)).toHaveLength(1);
    click("Prediction History");
    expect(screen.getByText("Same-fixture comparisons with Primary")).toBeTruthy();
    expect(global.fetch).toHaveBeenCalledTimes(1);
  } finally {global.fetch=previous;}
});
