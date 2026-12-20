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
  expect(url).toBe(`/api/sheets/${range}`);
  expect(options.cache).toBe("no-store");
});

test("new-bet analysis still stops when the source read fails", async () => {
  global.fetch = jest.fn().mockResolvedValue({ok: false, status: 503});
  await expect(fetchNewBets()).rejects.toThrow("Sheets request failed (HTTP 503)");
});

test("an explicit Sheet1-only refresh surfaces Sheets errors without reading fallback history", async () => {
  const log = jest.spyOn(console, "error").mockImplementation(() => {});
  try {
    global.fetch = jest.fn().mockResolvedValue({ok: false, status: 503});
    await expect(fetchSheetData("Sheet1", {fallbackToDatabase: false})).rejects.toThrow("HTTP 503");
    expect(global.fetch).toHaveBeenCalledTimes(1);
  } finally {
    log.mockRestore();
  }
});

test("a stalled Sheet1 body times out and startup history falls back to the database", async () => {
  jest.useFakeTimers();
  const log = jest.spyOn(console, "error").mockImplementation(() => {});
  try {
    const fallback = [{id: 1, HOME_TEAM: "United"}];
    global.fetch = jest.fn().mockImplementationOnce((_url, {signal}) =>
      Promise.resolve({ok: true, json: () => new Promise((_, reject) => {
        signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
      })})
    ).mockResolvedValueOnce({ok: true, json: async () => fallback});
    const pending = fetchSheetData();
    await Promise.resolve();
    jest.advanceTimersByTime(30000);
    expect(global.fetch.mock.calls[0][1].signal.aborted).toBe(false);
    jest.advanceTimersByTime(45000);
    await expect(pending).resolves.toEqual(fallback);
    expect(global.fetch.mock.calls.map(([url]) => url)).toEqual(["/api/sheets/Sheet1", "/api/bets"]);
    expect(jest.getTimerCount()).toBe(0);
  } finally {
    log.mockRestore();
    jest.useRealTimers();
  }
});
