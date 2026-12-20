import {useState} from "react";
import {renderHook, act} from "@testing-library/react";
import {fetchSheetData} from "../utils/fetchSheetData";
import {useCategoryAnalysis} from "./useCategoryAnalysis";

jest.mock("../utils/fetchSheetData", () => ({fetchSheetData: jest.fn()}));
afterEach(() => {jest.restoreAllMocks(); jest.clearAllMocks();});

function setup(initial) {
  const analyze = jest.fn();
  const busy = jest.fn();
  const filtered = jest.fn();
  const {result} = renderHook(() => {
    const [rows,setRows] = useState(initial);
    return useCategoryAnalysis(rows,setRows,filtered,busy,() => analyze(rows));
  });
  return {analyze,busy,filtered,run: () => act(async () => {await result.current();})};
}

test("replaces uncategorised fallback and resumes once with fresh history", async () => {
  const rows = [{TEAM_CATEGORY:"Women"}];
  fetchSheetData.mockResolvedValueOnce(rows);
  const {run,analyze,filtered} = setup([{TEAM_CATEGORY:null}]);
  await run();
  expect(fetchSheetData).toHaveBeenCalledWith("Sheet1",{fallbackToDatabase:false});
  expect(filtered).toHaveBeenCalledWith(rows);
  expect(analyze).toHaveBeenCalledTimes(1);
  expect(analyze).toHaveBeenCalledWith(rows);
  await run();
  expect(fetchSheetData).toHaveBeenCalledTimes(1);
});

test("invalid or unavailable history blocks analysis and allows retry", async () => {
  jest.spyOn(window,"alert").mockImplementation(() => {});
  fetchSheetData.mockRejectedValueOnce(new Error("HTTP 503"))
    .mockResolvedValueOnce([{TEAM_CATEGORY:"unknown"}]).mockResolvedValueOnce([{TEAM_CATEGORY:"Men"}]);
  const {run,busy,analyze} = setup([]);
  await run();
  await run();
  expect(analyze).not.toHaveBeenCalled();
  expect(busy).toHaveBeenLastCalledWith(false);
  await run();
  expect(analyze).toHaveBeenCalledTimes(1);
});
