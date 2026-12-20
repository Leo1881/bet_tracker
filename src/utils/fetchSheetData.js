import {sheetHistoryRow} from "./fixtureResult";
import {categoryLabels} from "./teamCategory";
import {fetchWithDeadline} from "./fetchWithDeadline";
import {convertSheetsDataToBets, importSheetsFixtureGrid} from "./sheetsFixtureImport";

const API_BASE_URL = "/api";
const BETS_URL = `${API_BASE_URL}/bets`;
const BLACKLIST_URL = `${API_BASE_URL}/blacklisted-teams`;
const TEAM_NOTES_URL = `${API_BASE_URL}/team-notes`;

async function fetchSheet(tab) {
  return fetchWithDeadline(`${API_BASE_URL}/sheets/${encodeURIComponent(tab)}`, response => {
    if (response.status === 401) throw new Error("Sign in to access Bet Tracker.");
    if (!response.ok) throw new Error(`Sheets request failed (HTTP ${response.status})`);
    return response.json();
  }, {cache: "no-store", timeout: tab === "Sheet1" ? 75000 : 30000});
}

async function fetchFixtureRows(tab) {
  const rows = importSheetsFixtureGrid(await fetchSheet(tab)).map(categoryLabels);
  return tab === "Sheet1" ? rows.map(sheetHistoryRow) : rows;
}

async function fetchDisplayRows(tab) {
  return (await fetchSheet(tab)).values ?? [];
}

// Helper function to convert Google Sheets data to team notes format
const convertSheetsDataToTeamNotes = (sheetsData) => {
  if (!sheetsData || sheetsData.length === 0) return [];

  const headers = sheetsData[0];
  const dataRows = sheetsData.slice(1);

  return dataRows.map((row, index) => {
    const teamNote = {};
    headers.forEach((header, colIndex) => {
      const value = row[colIndex] || "";
      teamNote[header] = value;
    });

    // Add an id for consistency
    teamNote.id = index + 1;

    return teamNote;
  });
};

export const fetchSheetData = async (sheetName = "Sheet1", {fallbackToDatabase = true} = {}) => {
  // For now, prioritize Google Sheets to get it working
  try {
    console.log(`Fetching from Google Sheets - ${sheetName}...`);
    const convertedData = ["Sheet1", "Sheet3"].includes(sheetName)
      ? await fetchFixtureRows(sheetName)
      : convertSheetsDataToBets(await fetchDisplayRows(sheetName));
    console.log(
      `Successfully fetched data from Google Sheets ${sheetName}:`,
      convertedData.length
    );
    return convertedData;
  } catch (error) {
    console.error(`Error fetching data from Google Sheets ${sheetName}:`, error);

    // Fallback to local server if Google Sheets fails (only for Sheet1)
    if (sheetName === "Sheet1" && fallbackToDatabase) {
      try {
        console.log("Google Sheets failed, trying local server...");
        const data = await fetchWithDeadline(BETS_URL, response => response.ok ? response.json() : null);

        if (data !== null) {
          console.log("Successfully fetched bets from database:", data.length);
          return data.map(categoryLabels).map(sheetHistoryRow);
        }
      } catch (dbError) {
        console.log("Local server also unavailable");
      }
    }

    throw error;
  }
};

export const fetchBlacklistedTeams = async () => {
  try {
    // Try local server first
    const data = await fetchWithDeadline(BLACKLIST_URL, response => response.ok ? response.json() : null);

    if (data !== null) {
      console.log(
        "Successfully fetched blacklisted teams from database:",
        data.length
      );
      return data;
    }
  } catch (error) {
    console.log("Local server unavailable, falling back to Google Sheets...");
  }

  // Fallback to Google Sheets
  try {
    console.log("Fetching blacklist from Google Sheets...");
    const sheetsData = await fetchDisplayRows("Sheet2");
    const convertedData = convertSheetsDataToBets(sheetsData);
    console.log(
      "Successfully fetched blacklisted teams from Google Sheets:",
      convertedData.length
    );
    return convertedData;
  } catch (error) {
    console.error("Error fetching blacklist from Google Sheets:", error);
    return [];
  }
};

export const fetchNewBets = async () => {
  // Never fall back to potentially stale database input for recommendation runs.
  return fetchFixtureRows("Sheet3");
};

export const fetchTeamNotes = async () => {
  try {
    // Try local server first
    const data = await fetchWithDeadline(TEAM_NOTES_URL, response => response.ok ? response.json() : null);

    if (data !== null) {
      console.log(
        "Successfully fetched team notes from database:",
        data.length
      );
      return data;
    }
  } catch (error) {
    console.log("Local server unavailable, falling back to Google Sheets...");
  }

  // Fallback to Google Sheets
  try {
    console.log("Fetching team notes from Google Sheets...");
    const sheetsData = await fetchDisplayRows("Sheet4");
    const convertedData = convertSheetsDataToTeamNotes(sheetsData);
    console.log(
      "Successfully fetched team notes from Google Sheets:",
      convertedData.length
    );
    return convertedData;
  } catch (error) {
    console.error("Error fetching team notes from Google Sheets:", error);
    return [];
  }
};
