import {normalizeFixtureDate} from "./fixtureDate.js";

export function standingsIssue(row) {
  const fields = ["HOME", "AWAY"].flatMap(side =>
    ["POSITION_NUMBER", "POINTS_FROM_TOP", "POINTS_FROM_BOTTOM"].map(key => row[side + "_TEAM_" + key]));
  fields.push(row.TOTAL_TEAMS_IN_LEAGUE);
  if (fields.every(value => /^cup$/i.test(String(value).trim()))) return null;
  const numbers = fields.map(value => /^\d+$/.test(String(value).trim()) ? Number(value) : NaN);
  if (!numbers.every(Number.isSafeInteger)) return "Check missing or invalid standings. Use Cup for cup fixtures.";
  const [home, ht, hb, away, at, ab, size] = numbers;
  if (home === away || Math.min(home, away) < 1 || Math.max(home, away) > size)
    return "Check league positions and league size.";
  if ((home === 1 && ht) || (away === 1 && at)) return "First place must be zero points from the top.";
  if ((home === size && hb) || (away === size && ab)) return "Last place must be zero points from the bottom.";
  if (ht + hb !== at + ab) return `Check points from top and bottom. Home totals ${ht + hb}, away totals ${at + ab}.`;
  if ((home - away) * (ht - at) < 0) return "The higher-ranked team has fewer points.";
  return null;
}

export function validateSnapshot(row, betId) {
  const input = row.snapshot?.input;
  if (!input || input.TEAM_CATEGORY !== row.team_category || input.BET_ID !== betId || normalizeFixtureDate(input.DATE, betId) !== row.date ||
      ["country", "league", "home_team", "away_team"].some(key => input[key.toUpperCase()] !== row[key]) ||
      !Array.isArray(row.snapshot.candidates) || !row.engine_version)
    throw new Error("Sheet3 snapshot does not match this recommendation.");
  const issue = standingsIssue(input);
  if (issue) throw new Error(issue);
}
