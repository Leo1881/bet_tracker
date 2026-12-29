import React from "react";
import {render,fireEvent,screen} from "@testing-library/react";
import ForebetReview from "./ForebetReview";

test("manual review allows retry and restoration for the selected match",()=>{
  const rec={match:"Everton vs Manchester City"};
  const apply=jest.fn().mockImplementationOnce(()=>{throw Error("Check the teams");});
  const {rerender}=render(<ForebetReview rec={rec} onApply={apply}/>);
  const box=screen.getByLabelText(/Forebet data/);
  const submit=screen.getByText("Recalculate Recommendation");
  expect(submit.disabled).toBe(true);
  fireEvent.change(box,{target:{value:"incorrect"}});
  fireEvent.click(submit);
  expect(screen.getByRole("alert").textContent).toBe("Check the teams");
  fireEvent.change(box,{target:{value:"corrected"}});
  fireEvent.click(submit);
  expect(apply).toHaveBeenLastCalledWith(rec,"corrected");
  const updated={...rec,forebet:{original:["X2"],enhanced:["Over 1.5"],games:[],adjustments:[]}};
  rerender(<ForebetReview rec={rec} data={updated.forebet} onApply={apply}/>);
  fireEvent.click(screen.getByText("Clear comparison"));
  expect(apply).toHaveBeenLastCalledWith(rec,null);
});

test.each([["Over 1.5","Pick changed"],["X2","Same pick"]])("both primary picks remain visible after review with %s",(pick,status)=>{
  const rec={forebet:{original:["X2"],enhanced:[pick],games:[],adjustments:[]}};
  const {rerender}=render(<ForebetReview rec={{}} data={rec.forebet}/>);
  const comparison=screen.getByRole("region",{name:"Primary pick comparison"});
  expect(comparison.closest("details")).toBeNull();
  expect(Array.from(comparison.querySelectorAll("strong"),node=>node.textContent)).toEqual(["X2",pick]);
  expect(comparison.textContent).toContain(status);
  rerender(<ForebetReview rec={{}}/>);
  expect(screen.queryByRole("region",{name:"Primary pick comparison"})).toBeNull();
});
