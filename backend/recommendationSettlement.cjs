const TEAM_ALIASES = {
  "man utd": "manchester united",
  "man united": "manchester united",
  hearts: "heart of midlothian",
  "heart of midlothian": "heart of midlothian",
};

// Evaluate if a recommendation was correct given actual scores (shared logic)
// actualResult: optional string like "Home Win", "Away Win", "Draw" for when scores are missing
// Note: Sheet1 "Win"/"Loss" is often the *bet* outcome, not match 1X2 — prefer scores when present.
function evaluateRecommendation(rec, homeTeam, awayTeam, homeScore, awayScore, actualResult) {
  if (!rec || String(rec).trim() === "") return null;
  const recLower = String(rec).toLowerCase();
  const hasScores = homeScore != null && awayScore != null;
  const total = (homeScore ?? 0) + (awayScore ?? 0);
  const homeWon = hasScores && homeScore > awayScore;
  const awayWon = hasScores && awayScore > homeScore;
  const draw = hasScores && homeScore === awayScore;
  const ar = String(actualResult || "").toLowerCase();
  const isDrawFromResult = ar.includes("draw") && !ar.includes("win");

  // "No clear winner" = system abstained from a clear prediction; not evaluable, fall back to secondary/tertiary
  if (recLower.includes("no clear")) return null;
  if (recLower.includes("avoid")) return null;

  const normalize = (v) => String(v ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  const normRec = (s) =>
    normalize(s)
      .replace(/\s+(to\s+)?win$/, "")
      .replace(/\s+avoid$/, "")
      .replace(/\s+fc\.?\s*$/i, "")
      .trim();
  const normTeam = (t) => TEAM_ALIASES[normRec(t)] ?? normRec(t);
  const teamMatches = (recTeam, gameTeam) => {
    const r = normTeam(recTeam);
    const g = normTeam(gameTeam);
    return r === g || g.includes(r) || r.includes(g);
  };
  const r = normRec(rec);

  const overMatch = r.match(/over\s+([\d.]+)/);
  if (overMatch) return hasScores ? total > parseFloat(overMatch[1]) : null;
  const underMatch = r.match(/under\s+([\d.]+)/);
  if (underMatch) return hasScores ? total < parseFloat(underMatch[1]) : null;

  // Double chance 12: home or away (not draw)
  if (r === "home or away" || r.includes("home or away")) {
    if (hasScores) return !draw;
    if (isDrawFromResult) return false;
    return null;
  }

  // Double chance: "Team or Draw" is correct if that team won OR the match drew
  const orDrawMatch = r.match(/^(.+?)\s+or\s+draw$/);
  if (orDrawMatch) {
    const teamPart = orDrawMatch[1].trim();
    const backsHome = teamMatches(teamPart, homeTeam);
    const backsAway = teamMatches(teamPart, awayTeam);
    if (!backsHome && !backsAway) return null;
    if (!hasScores) {
      // Without scores we cannot safely use Sheet1 Win/Loss (that's often the stake result)
      if (isDrawFromResult) return true;
      return null;
    }
    if (draw) return true;
    if (backsHome && homeWon) return true;
    if (backsAway && awayWon) return true;
    return false;
  }

  // Straight win on a team — requires scores (or we can't tell home vs away from "Win" alone)
  if (teamMatches(rec, homeTeam)) return hasScores ? homeWon : null;
  if (teamMatches(rec, awayTeam)) return hasScores ? awayWon : null;
  return null;
}

function parseScoreboardPick(pick, homeTeam, awayTeam) {
  const normalize = value => String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  const teamKey = value => {
    const name = normalize(value).replace(/\s+fc\.?$/, "");
    return Object.hasOwn(TEAM_ALIASES, name) ? TEAM_ALIASES[name] : name;
  };
  const text = normalize(pick);
  if (!text || ["skip", "abstain"].includes(text) || /\b(?:avoid|no clear)\b/.test(text)) return null;
  const totals = text.match(/^(over|under)\s+(\d+(?:\.\d+)?)(?:\s+goals?)?$/);
  if (totals) return {market: "Over/Under", selection: totals[1], line: Number(totals[2])};
  const exact = {
    "home win": ["Straight Win", "home"], "1": ["Straight Win", "home"],
    "away win": ["Straight Win", "away"], "2": ["Straight Win", "away"],
    draw: ["Straight Win", "draw"], x: ["Straight Win", "draw"],
    "home or away": ["Double Chance 12", "either"], "12": ["Double Chance 12", "either"],
    "double chance 12": ["Double Chance 12", "either"],
    "home or draw": ["Double Chance", "home"], "1x": ["Double Chance", "home"],
    "double chance 1x": ["Double Chance", "home"], "double chance home": ["Double Chance", "home"],
    "away or draw": ["Double Chance", "away"], x2: ["Double Chance", "away"],
    "double chance x2": ["Double Chance", "away"], "double chance away": ["Double Chance", "away"],
  };
  const shorthand = text.replace(/\s+/g, "");
  const token = ["1x", "x2", "12"].includes(shorthand) ? shorthand : text;
  if (Object.hasOwn(exact, token)) {
    const [market, selection] = exact[token];
    return {market, selection};
  }
  const doubleChance = /\s+or\s+draw$/.test(text);
  const team = teamKey(text.replace(/\s+or\s+draw$/, "").replace(/\s+(?:to\s+)?win$/, ""));
  const home = team && team === teamKey(homeTeam);
  const away = team && team === teamKey(awayTeam);
  return {market: doubleChance ? "Double Chance" : home || away ? "Straight Win" : "Unclassified",
    selection: home === away ? null : home ? "home" : "away"};
}

function settleScoreboardPick(pick, scores, awaitingScore) {
  if (!pick.selection) return "unscorable";
  if (!scores) return awaitingScore ? "pending" : "unscorable";
  const [home, away] = scores;
  if (pick.market === "Over/Under") {
    const goals = home + away;
    if (goals === pick.line) return "push";
    return (pick.selection === "over" ? goals > pick.line : goals < pick.line) ? "correct" : "incorrect";
  }
  const winner = home === away ? "draw" : home > away ? "home" : "away";
  const correct = pick.selection === "either" ? winner !== "draw" :
    pick.selection === winner || (pick.market === "Double Chance" && winner === "draw");
  return correct ? "correct" : "incorrect";
}

module.exports = {evaluateRecommendation, parseScoreboardPick, settleScoreboardPick};
