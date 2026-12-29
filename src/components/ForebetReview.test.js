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
  rerender(<ForebetReview rec={updated} onApply={apply}/>);
  fireEvent.click(screen.getByText("Restore Hybrid 10"));
  expect(apply).toHaveBeenLastCalledWith(updated,null);
});
