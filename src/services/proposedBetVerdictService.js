import { classifyMarketFamily, extractTotalsSideAndLine } from "./marketClassificationService";

const legacyVerdict = (bet, bestBet, homeTeam, awayTeam, teamsMatch, debugVerdictLog = () => {}) => {
    const h = (homeTeam || "").trim();
    const a = (awayTeam || "").trim();
    // Support multiple header formats (BET_TYPE, bet_type, Bet Type, etc.)
    const getBetField = (obj, ...keys) => {
      for (const k of keys) {
        const v = obj?.[k];
        if (v !== undefined && v !== null && String(v).trim() !== "") return String(v).trim();
      }
      return "";
    };
    const proposedType = getBetField(bet, "BET_TYPE", "bet_type", "Bet Type").toLowerCase();
    const proposedSelection = getBetField(bet, "BET_SELECTION", "bet_selection", "Bet Selection").toLowerCase();
    const teamIncluded = getBetField(bet, "TEAM_INCLUDED", "team_included", "Team Included");
    if (!proposedType && !proposedSelection && !teamIncluded) return null;

    const ourType = bestBet?.type || "";
    const ourBet = (bestBet?.recommendation?.bet ?? "").toString().trim();
    const ourReasoning = bestBet?.recommendation?.reasoning || "";

    debugVerdictLog(`Match: ${h} vs ${a}`, {
      proposedType,
      proposedSelection,
      teamIncluded,
      ourType,
      ourBet,
    });

    const isWin = (t) => classifyMarketFamily(t) === "Straight Win";
    const isDoubleChance12 = (t, s) =>
      classifyMarketFamily(t) === "Double Chance" &&
      (/\b12$/.test(t.trim()) || s.replace(/\s/g, "") === "12");
    const isDoubleChance = (t, s) =>
      classifyMarketFamily(t) === "Double Chance" && !isDoubleChance12(t, s);
    const isOverUnder = (t) => classifyMarketFamily(t) === "Over/Under";

    const ourIsAvoid = ourBet === "AVOID";
    const ourIsStraightWin = ourType === "Straight Win";
    const ourIsDoubleChance = ourType === "Double Chance";
    const ourIsDoubleChance12 = ourType === "Double Chance 12";
    const ourIsOverUnder = ourType === "Over/Under";

    if (ourIsAvoid) {
      debugVerdictLog("Verdict: DISAGREE (we recommend AVOID)");
      return {
        agrees: false,
        reason:
          ourReasoning ||
          "We recommend avoiding this match based on the analysis.",
      };
    }

    if (ourIsStraightWin) {
      const ourTeam = ourBet;
      const userBacksHome =
        teamsMatch(teamIncluded, h) || proposedSelection.includes("home");
      const userBacksAway =
        teamsMatch(teamIncluded, a) || proposedSelection.includes("away");
      const weBackHome = teamsMatch(ourTeam, h);
      const weBackAway = teamsMatch(ourTeam, a);
      const agrees =
        isWin(proposedType, proposedSelection) &&
        ((weBackHome && userBacksHome) || (weBackAway && userBacksAway));

      if (!agrees) {
        debugVerdictLog("Verdict: DISAGREE (Straight Win)", {
          ourTeam,
          userBacksHome,
          userBacksAway,
          weBackHome,
          weBackAway,
          isWin: isWin(proposedType, proposedSelection),
        });
      }
      return {
        agrees: !!agrees,
        reason: agrees
          ? undefined
          : ourReasoning || `We recommend Straight Win: ${ourTeam}.`,
      };
    }

    if (ourIsDoubleChance) {
      // Extract team from "Man Utd or Draw" format
      const ourTeam = ourBet.replace(/\s+or\s+draw$/i, "").trim();
      const userBacksHome =
        teamsMatch(teamIncluded, h) ||
        /1x|x1/.test((proposedSelection || "").replace(/\s/g, "")) ||
        teamsMatch((proposedSelection || "").replace(/\s+or\s+draw$/i, "").trim(), h);
      const userBacksAway =
        teamsMatch(teamIncluded, a) ||
        /x2|2x/.test((proposedSelection || "").replace(/\s/g, "")) ||
        teamsMatch((proposedSelection || "").replace(/\s+or\s+draw$/i, "").trim(), a);
      const weBackHome = teamsMatch(ourTeam, h);
      const weBackAway = teamsMatch(ourTeam, a);
      const agrees =
        isDoubleChance(proposedType, proposedSelection) &&
        ((weBackHome && userBacksHome) || (weBackAway && userBacksAway));

      if (!agrees) {
        debugVerdictLog("Verdict: DISAGREE (Double Chance)", {
          ourTeam,
          ourBet,
          userBacksHome,
          userBacksAway,
          weBackHome,
          weBackAway,
          isDoubleChance: isDoubleChance(proposedType, proposedSelection),
        });
      }
      return {
        agrees: !!agrees,
        reason: agrees
          ? undefined
          : ourReasoning || `We recommend Double Chance: ${ourBet}.`,
      };
    }

    if (ourIsDoubleChance12) {
      const agrees = isDoubleChance12(proposedType, proposedSelection);
      if (!agrees) {
        debugVerdictLog("Verdict: DISAGREE (Double Chance 12)", {
          ourBet,
          proposedType,
          proposedSelection,
        });
      }
      return {
        agrees: !!agrees,
        reason: agrees
          ? undefined
          : ourReasoning ||
            "We recommend Double Chance 12 (Home or Away – no draw).",
      };
    }

    if (ourIsOverUnder) {
      const ourLine = ourBet.toLowerCase();
      const proposedLine = `${proposedType} ${proposedSelection}`.toLowerCase();
      const ours = extractTotalsSideAndLine({ BET_SELECTION: ourBet });
      const proposed = extractTotalsSideAndLine({ BET_TYPE: proposedType, BET_SELECTION: proposedSelection });
      const sameLine = !!ours && !!proposed && ours.side === proposed.side;
      const proposedNum = proposed?.line;
      const ourNum = ours?.line;
      const agrees = isOverUnder(proposedType) && sameLine && ourNum === proposedNum;

      if (!agrees) {
        debugVerdictLog("Verdict: DISAGREE (Over/Under)", {
          ourLine,
          proposedLine,
          sameLine,
          ourNum,
          proposedNum,
          isOverUnder: isOverUnder(proposedType, proposedSelection),
        });
      }
      return {
        agrees: !!agrees,
        reason: agrees
          ? undefined
          : ourReasoning || `We recommend Over/Under: ${ourBet}.`,
      };
    }

    debugVerdictLog("Verdict: DISAGREE (could not compare)", { ourType, ourBet });
    return {
      agrees: false,
      reason: ourReasoning || "Recommendation type could not be compared.",
    };
  };

export function getProposedBetVerdict(bet, bestBet, homeTeam, awayTeam, teamsMatch, debugVerdictLog = () => {}) {
  const original = legacyVerdict(bet, bestBet, homeTeam, awayTeam, teamsMatch, debugVerdictLog);
  if (!original) return null;
  const field = (...keys) => keys.map(k => String(bet?.[k] ?? "").trim()).find(Boolean) || "";
  const type = field("BET_TYPE", "bet_type", "Bet Type");
  const selection = field("BET_SELECTION", "bet_selection", "Bet Selection");
  const team = field("TEAM_INCLUDED", "team_included", "Team Included");
  const pick = String(bestBet?.recommendation?.bet ?? "").trim();
  const market = bestBet?.type;
  const result = (category, reason) => ({...original, agrees: category === "Agree", category, reason: reason ?? original.reason});
  if (/^avoid$/i.test(pick)) return result("Avoid recommended");
  const side = value => {
    if (!value) return null;
    const v = value.trim().replace(/\s+or\s+draw$/i, "");
    const h = /^(home(?: win| or draw)?|1|1x|x1)$/i.test(v) || teamsMatch(v, homeTeam);
    const a = /^(away(?: win| or draw)?|2|x2|2x)$/i.test(v) || teamsMatch(v, awayTeam);
    return h === a ? null : h ? "H" : "A";
  };
  const family = classifyMarketFamily(type);
  const oursFamily = market === "Double Chance 12" ? "Double Chance" : market;
  const outcome = (f, t, sel, tm) => {
    const compact = sel.replace(/\s/g, "").toLowerCase();
    if (f === "Double Chance" && (/\b12$/i.test(t) || /^(12|homeoraway)$/.test(compact))) return ["H","A"];
    const fromSelection = side(sel), fromTeam = side(tm), fromType = side(t.replace(/^double chance\s+/i,""));
    const sides = [...new Set([fromSelection,fromTeam,fromType].filter(Boolean))];
    if (sides.length !== 1) return null;
    return f === "Straight Win" ? sides : f === "Double Chance" ? [...sides,"D"] : null;
  };
  if (family === "Over/Under" && oursFamily === "Over/Under") {
    const u = extractTotalsSideAndLine({BET_TYPE:type,BET_SELECTION:selection});
    const o = extractTotalsSideAndLine({BET_SELECTION:pick.replace(/\s+goals$/i,"")});
    if (!u || !o) return result("Disagree", "Totals selection could not be compared.");
    if (u.side === o.side) return result(u.line === o.line ? "Agree" : "Compatible selection");
    return result("Disagree");
  }
  const resultFamilies = ["Straight Win","Double Chance"];
  if (resultFamilies.includes(family) && resultFamilies.includes(oursFamily)) {
    const u = outcome(family,type,selection,team);
    const o = market === "Double Chance 12" ? ["H","A"] : outcome(oursFamily,"",pick,"");
    if (!u || !o) return result("Disagree", "Selection is ambiguous or could not be compared.");
    const subset = (a,b) => a.every(x => b.includes(x));
    if (subset(u,o) && subset(o,u)) return result("Agree");
    return result(subset(u,o) || subset(o,u) ? "Compatible selection" : "Disagree");
  }
  if ([...resultFamilies,"Over/Under"].includes(family) && [...resultFamilies,"Over/Under"].includes(oursFamily)) return result("Different market");
  return result("Disagree");
}
