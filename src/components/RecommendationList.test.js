import {render,screen,fireEvent,within} from "@testing-library/react";
import RecommendationList from "./RecommendationList";

const card=(bet,confidence,riskLevel)=>({recommendation:{bet,confidence,modelScore:confidence},riskLevel,stakeEligible:bet!=="AVOID"});
const ready=card("X2",79.5,"Medium");
const rows=[
  {match:"A",primary:card("AVOID",0,"High"),proposedBetLabel:"Home Win"},
  {match:"B",primary:ready,proposedBetLabel:"Double Chance – X 2",proposedBetVerdict:{category:"Agree"}},
  {match:"C",primary:card("Home Win",86,"High"),secondary:ready,odds:1.4,proposedBetLabel:"1X",proposedBetVerdict:{category:"Compatible selection"}},
];
const click=name=>fireEvent.click(screen.getByRole("button",{name}));
const matches=()=>screen.getAllByRole("rowheader").map(node=>node.textContent);
test("summary and filters use only the displayed primary",()=>{
  render(<RecommendationList recommendations={rows}/>);
  expect(screen.getAllByRole("definition").map(n=>n.textContent)).toEqual(["3","2","1","1"]);
  expect(matches()).toEqual(["C","B","A"]);
  expect(screen.getByText("79.5")).toBeTruthy();
  expect(screen.getByText("Double Chance – X 2")).toBeTruthy();
  for (const [name,expected] of Object.entries({"Recommendations only":["C","B"],"Ticket-ready only":["B"],
    Agree:["B"],Different:["C"],"AVOID only":["A"]})) {
    click(name);
    expect(matches()).toEqual(expected);
  }
  expect(within(screen.getAllByRole("row")[1]).getAllByText("—")).toHaveLength(4);
  fireEvent.change(screen.getByLabelText("Risk"),{target:{value:"Medium"}});
  expect(screen.getByText("No fixtures match these filters.")).toBeTruthy();
  click("Clear filters");
  expect(matches()).toHaveLength(3);
});
test("one sort order, missing values stay last and input stays unchanged",()=>{
  render(<RecommendationList recommendations={rows}/>);
  click(/Model score/);
  expect(matches()).toEqual(["B","C","A"]);
  click("Odds");
  click(/Odds/);
  expect(matches()).toEqual(["C","A","B"]);
  expect(rows.map(row=>row.match)).toEqual(["A","B","C"]);
});
