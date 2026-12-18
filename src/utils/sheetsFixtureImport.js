import {normalizeSheetsDateSerial} from "./fixtureDate.js";

// Find header row (in case row 0 is a title) - look for BET_ID, HOME_TEAM, or similar
const findHeaderRow = (sheetsData) => {
  const markers = ["bet_id", "home_team", "date", "country", "result"];
  for (let i = 0; i < Math.min(5, sheetsData.length); i++) {
    const row = sheetsData[i] || [];
    const rowStr = row.map((c) => String(c || "").toLowerCase()).join("|");
    if (markers.some((m) => rowStr.includes(m))) return i;
  }
  return 0;
};

// Helper function to convert Google Sheets data to the expected format
export function convertSheetsDataToBets(sheetsData) {
  if (!sheetsData || sheetsData.length === 0) return [];

  const headerRowIndex = findHeaderRow(sheetsData);
  const headers = sheetsData[headerRowIndex];
  const dataRows = sheetsData.slice(headerRowIndex + 1);

  return dataRows.map((row, index) => {
    const bet = {};
    headers.forEach((header, colIndex) => {
      const value = row[colIndex] ?? "";
      bet[String(header).trim().toUpperCase() === "TEAM_CATEGORY" ? "TEAM_CATEGORY" : header] = value;
    });

    bet.id = index + 1;

    return bet;
  });
}

// A single grid read gives the formatted fields and date metadata from the same rows.
export function sheetsFixtureDisplayRows(sheet) {
  const data = sheet?.sheets?.[0]?.data?.[0];
  if (!data) throw new Error("Missing fixture sheet grid");
  const cells = (data.rowData ?? []).map(row => row.values ?? []);
  const displayRows = cells.map(row => row.map(cell => cell.formattedValue));
  const headerIndex = findHeaderRow(displayRows);
  const dateColumn = displayRows[headerIndex]?.findIndex(value => String(value ?? "").trim().toUpperCase() === "DATE") ?? -1;
  if (dateColumn >= 0) {
    for (let index = headerIndex + 1; index < cells.length; index++) {
      const date = cells[index][dateColumn];
      const format = date?.effectiveFormat?.numberFormat?.type;
      if (format !== "DATE" && format !== "DATE_TIME") continue;
      const canonical = normalizeSheetsDateSerial(date.effectiveValue?.numberValue);
      if (canonical) displayRows[index][dateColumn] = canonical;
    }
  }
  while (displayRows.length && displayRows.at(-1).every(value => value == null || value === "")) {
    displayRows.pop();
  }
  return displayRows;
}

export function importSheetsFixtureGrid(sheet) {
  return convertSheetsDataToBets(sheetsFixtureDisplayRows(sheet));
}
