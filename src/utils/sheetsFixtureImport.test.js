import {importSheetsFixtureGrid} from "./sheetsFixtureImport";
import {normalizeFixtureDate, normalizeSheetsDateSerial} from "./fixtureDate";
import {buildHistoricalMatchHistory} from "../services/historicalMatchService";
import {replayRecommendations} from "../services/recommendationBacktestService";

const columns = ["DATE", "BET_ID", "COUNTRY", "LEAGUE", "HOME_TEAM", "AWAY_TEAM", "HOME_SCORE", "AWAY_SCORE", "ODDS1", "RESULT"];
const formatted = formattedValue => ({formattedValue});
const dateCell = (display, serial, type = "DATE") => ({
  formattedValue: display, effectiveValue: {numberValue: serial},
  effectiveFormat: {numberFormat: {type}},
});
const header = {values: columns.map(formatted)};
const row = (date, betId = "", away = "B") => ({
  values: [date, ...[betId, "X", "Y", "A", away, "02", "0", "1.20", "Win"].map(formatted)],
});
const grid = (...rows) => ({sheets: [{data: [{rowData: [header, ...rows]}]}]});

test("a typed fixture date takes priority over display text and a different booking day", () => {
  const [withAnchor, withoutAnchor] = importSheetsFixtureGrid(grid(
    row(dateCell("2Aug", 46236), "2026/07/30 - 565"),
    row(dateCell("06-Jul", 45844)),
  ));
  expect(withAnchor).toMatchObject({DATE: "2026-08-02", BET_ID: "2026/07/30 - 565", HOME_SCORE: "02", ODDS1: "1.20"});
  expect(withoutAnchor).toMatchObject({DATE: "2025-07-06", BET_ID: ""});
});

test("non-date formats, text dates and missing cells retain their original values", () => {
  const records = importSheetsFixtureGrid(grid(
    row(dateCell("46,236", 46236, "NUMBER")),
    row(formatted("12-Jan"), "2025/12/30 - 123"),
    row(formatted("2026-01-02")),
    row({}),
  ));
  expect(records.map(r => r.DATE)).toEqual(["46,236", "12-Jan", "2026-01-02", ""]);
  expect(records.map(r => normalizeFixtureDate(r.DATE, r.BET_ID))).toEqual([null, "2026-01-12", "2026-01-02", null]);
  expect(normalizeFixtureDate("2Aug", "")).toBeNull();
});

test("Google Sheets fractions represent wall-clock time and never shift the fixture day", () => {
  expect(normalizeSheetsDateSerial(46236.99999)).toBe("2026-08-02");
  expect(normalizeSheetsDateSerial(46236.00001)).toBe("2026-08-02");
  expect(normalizeSheetsDateSerial(46022.9)).toBe("2025-12-31");
  expect(normalizeFixtureDate(46023.01, "2025/12/30 - 1")).toBe("2026-01-01");
});

test.each([null, "", "46236", NaN, Infinity, -1, 2_958_466])("rejects invalid Sheets serial %p", value => {
  expect(normalizeSheetsDateSerial(value)).toBeNull();
});

test("typed dates, JSON numeric dates and anchored text deduplicate to the same fixture", () => {
  const [typed, anchored] = importSheetsFixtureGrid(grid(
    row(dateCell("2Aug", 46236)), row(formatted("02-Aug"), "2026/07/30 - 565"),
  ));
  const numeric = {...typed, DATE: 46236.9};
  const {matches, diagnostics} = buildHistoricalMatchHistory([typed, anchored, numeric]);
  expect(matches).toHaveLength(1);
  expect(matches[0].normalizedDate).toBe("2026-08-02");
  expect(diagnostics.invalidDates).toEqual([]);
});

test("replay filters same-day and future results after import normalization", () => {
  const rows = importSheetsFixtureGrid(grid(
    row(dateCell("1Aug", 46235)),
    row(dateCell("2Aug", 46236)),
    row(formatted("2026-08-02"), "", "C"),
    row(dateCell("3Aug", 46237)),
  ));
  const seen = [];
  replayRecommendations(rows, (prior, fixture) => {
    seen.push([fixture.DATE, prior.map(match => match.DATE)]);
    expect(fixture.HOME_SCORE).toBeUndefined();
    return null;
  }, {holdoutStart: "2026-08-02", modelVersion: "BV01", holdoutOnly: true});
  expect(seen).toEqual([
    ["2026-08-02", ["2026-08-01"]],
    ["2026-08-02", ["2026-08-01"]],
    ["2026-08-03", ["2026-08-01", "2026-08-02", "2026-08-02"]],
  ]);
});

test("legacy dates without a booking ID deduplicate and sort by the inferred calendar date in replay", () => {
  const rows = importSheetsFixtureGrid(grid(
    row(formatted("31-Dec")),
    row(formatted("2025-12-31")),
    row(formatted("01-Jan")),
    row(formatted("01-Jan"), "2025/12/31 - 1", "C"),
  ));
  const {matches, diagnostics} = buildHistoricalMatchHistory(rows);
  expect(matches.map(match => match.normalizedDate).sort()).toEqual(["2025-01-01", "2025-12-31", "2026-01-01"]);
  expect(diagnostics.invalidDates).toEqual([]);
  const seen = [];
  replayRecommendations(rows, (prior, fixture) => {
    seen.push([fixture.DATE.slice(0, 7), prior.map(match => match.DATE)]);
    return null;
  }, {holdoutStart: "2025-12-01", modelVersion: "BV01", holdoutOnly: true});
  expect(seen).toEqual([
    ["2025-12", ["2025-01-01"]],
    ["2026-01", ["2025-01-01", "2025-12-31"]],
  ]);
});
