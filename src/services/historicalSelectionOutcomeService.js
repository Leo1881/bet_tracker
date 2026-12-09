export function verifiedMarketOutcome({score, family, selection}) {
  if (!score) return null;
  const [home, away] = score;
  let won;
  if (family === "Straight Win" && ["Home", "Away", "Draw"].includes(selection)) won = {Home: home > away, Away: away > home, Draw: home === away}[selection];
  if (family === "Double Chance" && ["1X", "X2", "12"].includes(selection)) won = {"1X": home >= away, X2: away >= home, 12: home !== away}[selection];
  const totals = family === "Over/Under" && /^(Over|Under) (\d+(?:\.\d+)?)$/.exec(selection);
  if (totals) {
    const line = Number(totals[2]);
    if (home + away === line) return "push";
    won = totals[1] === "Over" ? home + away > line : home + away < line;
  }
  return won === undefined ? null : won ? "win" : "loss";
}
