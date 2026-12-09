import { parseFinalScore } from "./historicalMatchService";
import { extractTotalsSideAndLine } from "./marketClassificationService";

// null means not evaluable; never infer the recommendation outcome from RESULT.
export function evaluateRecommendationOutcome(recommendation, row, teamsMatch = (a,b) => !!a && !!b && String(a).trim().toLowerCase() === String(b).trim().toLowerCase()) {
  const home = parseFinalScore(row.HOME_SCORE ?? row.home_score ?? row.actual_home_score);
  const away = parseFinalScore(row.AWAY_SCORE ?? row.away_score ?? row.actual_away_score);
  if (home === null || away === null) return null;
  const rec = String(recommendation ?? "").trim().toLowerCase();
  if (!rec || rec === "avoid") return null;
  const totals = extractTotalsSideAndLine({BET_SELECTION: rec});
  if (totals) {
    if (home + away === totals.line) return null;
    return totals.side === "over" ? home + away > totals.line : home + away < totals.line;
  }
  const compact = rec.replace(/\s+/g, "");
  if (["12","double chance 12","home or away"].includes(rec) || compact === "12") return home !== away;
  if (["1x","double chance home","double chance 1x","home or draw"].includes(rec) || compact === "1x") return home >= away;
  if (["x2","double chance away","double chance x2","away or draw"].includes(rec) || compact === "x2") return away >= home;
  if (["home win","1"].includes(rec)) return home > away;
  if (["away win","2"].includes(rec)) return away > home;
  if (["draw","x"].includes(rec)) return home === away;
  const dc = /\s+or\s+draw$/.test(rec);
  const team = rec.replace(/\s+or\s+draw$/, "").replace(/\s+win$/, "");
  const h = teamsMatch(team, row.HOME_TEAM ?? row.home_team);
  const a = teamsMatch(team, row.AWAY_TEAM ?? row.away_team);
  if (h === a) return null;
  return h ? (dc ? home >= away : home > away) : (dc ? away >= home : away > home);
}
