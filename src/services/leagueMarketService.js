import { normalizeMarket } from "./dashboardService";

const norm = value => String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");

export function historicalSelection(row) {
  if (/^(void(ed)?|postponed|cancelled|canceled|push(ed)?|refund(ed)?|pending)$/.test(norm(row.RESULT))) return null;
  const {family, selection} = normalizeMarket(row);
  if (family === "Straight Win" && ["Home", "Away", "Draw"].includes(selection)) {
    return selection === "Draw" ? selection : selection + " Win";
  }
  if (family === "Double Chance" && ["1X", "X2", "12"].includes(selection)) return selection;
  if (family === "Over/Under" && /^(Over|Under) \d+\.5$/.test(selection)) return selection;
  return null;
}

function won(key, match) {
  const home = match.outcome === "H";
  const draw = match.outcome === "D";
  switch (key) {
    case "Home Win": return home;
    case "Away Win": return match.outcome === "A";
    case "Draw": return draw;
    case "1X": return home || draw;
    case "X2": return !home;
    case "12": return !draw;
    default: {
      const [side, line] = key.split(" ");
      return side === "Over" ? match.totalGoals > Number(line) : match.totalGoals < Number(line);
    }
  }
}

// Input matches are already unique, settled and strictly earlier than the fixture.
export function applyLeagueMarkets(cards, matches, bet, asOf) {
  const country = norm(bet.COUNTRY);
  const league = norm(bet.LEAGUE);
  const records = new Map();
  for (const match of matches) {
    if (!match.selections?.length || (asOf && match.normalizedDate >= asOf) ||
        norm(match.COUNTRY) !== country || norm(match.LEAGUE) !== league) continue;
    for (const key of match.selections) {
      const record = records.get(key) ?? {key, wins: 0, total: 0, drawLosses: 0};
      record.total++;
      if (won(key, match)) record.wins++;
      else if (match.outcome === "D") record.drawLosses++;
      records.set(key, record);
    }
  }

  const proposed = historicalSelection(bet);
  return cards.map(card => {
    const key = card.marketKey === "SW"
      ? (card.teamForBet === bet.HOME_TEAM ? "Home Win" : "Away Win")
      : card.marketKey;
    const record = records.get(key);
    if (!record) return card;
    const {wins, total} = record;
    const warning = total >= 10 && wins * 10 < total * 7;
    const bonus = card.stakeEligible && total >= 20 && wins * 10 >= total * 9 ? 3 : 0;
    const leagueMarket = {...record, warning, bonus, proposed: proposed === key};
    // Ranking points never change model confidence, risk, or eligibility.
    if (!bonus) return {...card, leagueMarket};
    const adjustedScore = card.adjustedScore + bonus;
    return {...card, leagueMarket, adjustedScore, bestBetScore: adjustedScore,
      recommendation: {...card.recommendation, rankingScore: adjustedScore}};
  });
}
