import {render,screen,fireEvent,within} from "@testing-library/react";
import TopRecommendations from "./TopRecommendations";

const card=(bet,confidence)=>({type:"Double Chance",marketKey:"1X",riskLevel:"Low",
  recommendation:{bet,confidence,totalBets:12,unbeaten:12}});
const fixture={match:"A vs B",bestBet:card("A or Draw",85),proposedBetLabel:"Win – Home Win",
  proposedSelection:{BET_TYPE:"Win",BET_SELECTION:"Home Win"},winOdds:[1.42,6],proposedBetVerdict:{category:"Compatible selection"}};
const rows=()=>screen.getAllByRole("row").slice(1);
const change=(name,value)=>fireEvent.change(screen.getByLabelText(name),{target:{value}});
test("original ranks survive sorting and repeated names never expand the shortlist",()=>{
  const fixtures=Array.from({length:23},(_,i)=>({...fixture,bestBet:card("A or Draw",99-i)}));
  render(<TopRecommendations recommendations={[{bestBet:card("AVOID",100)},...fixtures]}/>);
  expect(rows()).toHaveLength(22);
  fireEvent.click(screen.getByRole("button",{name:/Model score/}));
  expect(rows()[0].cells[0].textContent.trim()).toBe("22");
  fireEvent.click(screen.getByLabelText("Top 22 only"));
  expect(rows()).toHaveLength(23);
  expect(rows()[22].className).not.toContain("bg-green");
  fireEvent.click(screen.getByLabelText("Pin Top 22"));
  expect(rows()[0].cells[0].textContent.trim()).toBe("23");
  expect(screen.queryByText("AVOID")).toBeNull();
});
test("separates prices and reports the selected market's sample and comparison",()=>{
  render(<TopRecommendations recommendations={[fixture,{match:"C vs D",primary:{...card("OVER 1.5",80),marketKey:"Over 1.5",riskLevel:"Medium"}}]}/>);
  const first=within(rows()[0]);
  expect(first.getByText("100.0%").className).toContain("text-green");
  expect(first.getByText("Small sample")).toBeTruthy();
  expect(first.getByText("Compatible selection")).toBeTruthy();
  expect(first.getByText("1.42")).toBeTruthy();
  expect(rows()[0].lastChild.textContent).toBe("—");
  change("Market","Over");
  expect(rows()[0].cells[0].textContent.trim()).toBe("🥈 2");
  change("Risk level","Low");
  expect(screen.queryByRole("table")).toBeNull();
  change("Risk level","Medium");
  change("Minimum score","85");
  expect(screen.queryByRole("table")).toBeNull();
  change("Minimum score","80");
  expect(rows()).toHaveLength(1);
  change("Minimum games","13");
  expect(screen.queryByRole("table")).toBeNull();
});
