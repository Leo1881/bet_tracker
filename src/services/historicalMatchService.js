import {teamCategory} from "../utils/teamCategory";
import { historicalSelection } from "./leagueMarketService";
import {normalizeFixtureDate} from "../utils/fixtureDate";

// Match-level evidence only. Never mutate or remove betting records.
const normalize = value => String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");

export function parseFinalScore(value) {
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (typeof value === "string" && !/^\d+$/.test(value.trim())) return null;
  const score = Number(value);
  return Number.isSafeInteger(score) && score >= 0 ? score : null;
}

export function fixtureKey(row) {
  const date = normalizeFixtureDate(row.DATE, row.BET_ID);
  const parts = [date, ...["COUNTRY", "LEAGUE", "HOME_TEAM", "AWAY_TEAM"].map(field => normalize(row[field]))];
  if (teamCategory(row.TEAM_CATEGORY)) parts.push(teamCategory(row.TEAM_CATEGORY));
  return parts.every(Boolean) ? JSON.stringify(parts) : null;
}

export function buildHistoricalMatchHistory(rows = []) {
  const groups = new Map();
  const diagnostics = { missingIdentity: [], invalidDates: [], invalidScores: [], conflicts: [], incompleteFixtures: [] };
  rows.forEach((row, index) => {
    const key = fixtureKey(row);
    if (!normalizeFixtureDate(row.DATE, row.BET_ID)) diagnostics.invalidDates.push(index);
    if (!key) { diagnostics.missingIdentity.push(index); return; }
    if (!groups.has(key)) groups.set(key, new Map());
    const home = parseFinalScore(row.HOME_SCORE);
    const away = parseFinalScore(row.AWAY_SCORE);
    if (home === null || away === null) {
      diagnostics.invalidScores.push(index);
      return;
    }
    const scores = groups.get(key);
    const scoreKey = JSON.stringify([home, away]);
    if (!scores.has(scoreKey)) {
      scores.set(scoreKey, {
        DATE: row.DATE, normalizedDate: JSON.parse(key)[0], BET_ID: row.BET_ID, COUNTRY: row.COUNTRY, LEAGUE: row.LEAGUE,
        TEAM_CATEGORY: teamCategory(row.TEAM_CATEGORY),
        HOME_TEAM: row.HOME_TEAM, AWAY_TEAM: row.AWAY_TEAM,
        HOME_SCORE: home, AWAY_SCORE: away,
        outcome: home > away ? "H" : home < away ? "A" : "D",
        totalGoals: home + away,
        selections: [],
      });
    }
    const selections = scores.get(scoreKey).selections;
    const selection = historicalSelection(row);
    if (selection && !selections.includes(selection)) selections.push(selection);
  });
  const matches = [];
  for (const [key, scores] of groups) {
    if (scores.size > 1) diagnostics.conflicts.push({ key, scores: [...scores.keys()].map(JSON.parse) });
    else if (!scores.size) diagnostics.incompleteFixtures.push(key);
    else matches.push({ ...scores.values().next().value, fixtureKey: key });
  }
  return { matches, diagnostics };
}
