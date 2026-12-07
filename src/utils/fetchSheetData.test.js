import {fetchNewBets, fetchSheetData} from "./fetchSheetData";

const originalFetch = global.fetch;
const payload = {sheets: [{data: [{rowData: [
  {values: ["DATE", "ODDS1"].map(formattedValue => ({formattedValue}))},
  {values: [
    {formattedValue: "2Aug", effectiveValue: {numberValue: 46236.9}, effectiveFormat: {numberFormat: {type: "DATE_TIME"}}},
    {formattedValue: "1.20", effectiveValue: {numberValue: 1.2}},
  ]},
]}]}]};

afterEach(() => {
  global.fetch = originalFetch;
});

test.each([
  ["Sheet1", () => fetchSheetData()],
  ["Sheet3", fetchNewBets],
])("live %s requests typed data for fixture rows without converting odds", async (range, fetchRows) => {
  global.fetch = jest.fn().mockResolvedValue({ok: true, json: async () => payload});
  await expect(fetchRows()).resolves.toEqual([{DATE: "2026-08-02", ODDS1: "1.20", id: 1}]);
  expect(global.fetch).toHaveBeenCalledTimes(1);
  const [url, options] = global.fetch.mock.calls[0];
  const params = new URL(url).searchParams;
  expect(params.get("ranges")).toBe(range);
  expect(params.get("fields")).toContain("effectiveValue/numberValue");
  expect(options.cache).toBe("no-store");
});

test("new-bet analysis still stops when the source read fails", async () => {
  global.fetch = jest.fn().mockResolvedValue({ok: false, status: 503});
  await expect(fetchNewBets()).rejects.toThrow("Google Sheets HTTP 503");
});
