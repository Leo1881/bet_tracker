/** @jest-environment node */

import { jsPDF } from "jspdf";
import { generatePDFReport } from "./pdfService";

jest.mock("jspdf");

test("generates a landscape A4 report with recommendations across multiple pages", async () => {
  const actual = jest.requireActual("jspdf");
  jsPDF.mockImplementation((...args) => {
    const pdf = new actual.jsPDF(...args);
    pdf.save = jest.fn();
    return pdf;
  });
  const rows = Array.from({length: 40}, (_, index) => ({
    HOME_TEAM: `Home ${index + 1}`, AWAY_TEAM: `Away ${index + 1}`,
    COUNTRY: "Test country", LEAGUE: "Test league", confidenceScore: 8,
    historicalWins: 6, historicalLosses: 2, scoringRecommendation: {type: "Over 1.5"},
  }));
  const recommendations = rows.map(row => ({
    match: `${row.HOME_TEAM} vs ${row.AWAY_TEAM}`,
    primary: {recommendation: {bet: "Under 4.5", confidence: 8.3}},
  }));

  await generatePDFReport(rows, recommendations);

  expect(jsPDF).toHaveBeenCalledWith("l", "mm", "a4");
  const pdf = jsPDF.mock.results[0].value;
  expect(pdf.internal.pageSize.getWidth()).toBeCloseTo(297, 0);
  expect(pdf.internal.pageSize.getHeight()).toBeCloseTo(210, 0);
  expect(pdf.getNumberOfPages()).toBe(2);
  expect(pdf.output()).toEqual(expect.stringContaining("Bet Analysis Report"));
  expect(pdf.output()).toEqual(expect.stringContaining("Home 40 v Away 40"));
  expect(pdf.output()).toEqual(expect.stringContaining("Under 4.5"));
  expect(pdf.output()).toEqual(expect.stringContaining("Over 1.5"));
  expect(pdf.save).toHaveBeenCalledWith(expect.stringMatching(/^bet-analysis-report-\d{4}-\d{2}-\d{2}\.pdf$/));
});
