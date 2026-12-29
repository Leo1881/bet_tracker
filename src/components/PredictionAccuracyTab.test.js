import {render,screen} from "@testing-library/react";
import {MissedOpportunities} from "./PredictionAccuracyTab";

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
