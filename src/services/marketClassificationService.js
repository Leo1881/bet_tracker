// Shared historical market classification. Unknown types are not straight wins.
export function classifyMarketFamily(value) {
  const type = String(value ?? "").trim().toLowerCase();
  if (/^double chance(?:\s+(?:1x|x2|12))?$/.test(type)) return "Double Chance";
  if (/^(?:over|under)(?:\s*\d+(?:[.,]\d+)?)?$/.test(type) || type === "over/under") return "Over/Under";
  if (["win", "straight win", "1x2"].includes(type)) return "Straight Win";
  return "Other";
}

export function extractTotalsSideAndLine(bet) {
  for (const value of [bet.BET_TYPE ?? bet.bet_type, bet.BET_SELECTION ?? bet.bet_selection, bet.TEAM_INCLUDED ?? bet.team_included]) {
    const m = String(value ?? "").trim().toLowerCase().match(/^(over|under|o|u)\s*(\d+(?:[.,]\d+)?)$/);
    if (m) return {side: m[1] === "under" || m[1] === "u" ? "under" : "over", line: Number(m[2].replace(",", "."))};
  }
  return null;
}
