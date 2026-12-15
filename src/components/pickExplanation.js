import {getProposedBetVerdict} from "../services/proposedBetVerdictService";
import {teamsMatch} from "../utils/teamNameUtils";

export function formRecord(form, side) {
  const [wins, draws, losses] = ["Wins", "Draws", "Losses"].map(key => Number(form?.[side + key] ?? 0));
  return {wins, draws, losses, total: wins + draws + losses};
}

function rejection(card) {
  const reasons = (card.eligibilityReasons || []).join(" ");
  if (card.marketReasons?.some(item => item.id === "upstream-avoid"))
    return "The initial fixture review flagged this game before the markets were ranked.";
  if (/Wilson lower bound/i.test(reasons))
    return "After allowing for the number of games available, the past results were too uncertain.";
  if (/draw rate/i.test(reasons)) return "Too many of the past games ended level.";
  if (/odds policy/i.test(reasons)) return "The win odds were missing or outside the range allowed for this team’s form.";
  if (/score below/i.test(reasons)) return "It scored below the minimum for this market.";
  if (/sample|insufficient history|too few/i.test(reasons)) return "There were too few past games to judge it.";
  if (/separation|ranked higher/i.test(reasons)) return "The evidence didn’t clearly favour this side over the alternative.";
  return "It didn’t pass the market checks. See technical details for the exact rule.";
}

function history(card) {
  const r = card.recommendation;
  if (r.scoreEvidence === "Context-only")
    return "The score relies on context alone. Past results for this market carry no weight.";
  const n = r.totalBets ?? r.totalGames ?? r.total;
  if (!n) return "No historical sample size was recorded for this pick.";
  const rate = r.historicalSuccessRate ?? r.successRate ?? r.winRate;
  const hits = r.hits ?? r.unbeaten ?? (Number.isFinite(rate) ? Math.round(rate * n / 100) : null);
  const sample = hits == null ? `The engine reviewed ${n} games.` :
    `This outcome occurred in ${hits} of ${n} past games in the sample.`;
  const opponent = r.opponentEvidence;
  const caution = opponent?.effectiveWeight === 0 && opponent.total < 3
    ? " There were too few separate opponent results to influence the score." : "";
  return sample + (n < 20 ? " That’s a small sample." : "") + caution;
}

function explainRejection(card) {
  const score = card.recommendation.modelScore;
  const minimum = card.minimumScore ?? 70;
  const reasons = card.eligibilityReasons || [];
  const messages = [];
  if (Number.isFinite(score)) {
    messages.push(score < minimum
      ? `It scored ${score.toFixed(1)}, below the minimum of ${minimum}.`
      : `It scored ${score.toFixed(1)} out of 100.`);
  }
  const otherReasons = reasons.filter(reason => !/model score below/i.test(reason));
  if (otherReasons.length || card.marketReasons?.length || !messages.length || score >= minimum) {
    const minimumSample = card.marketReasons?.find(item => item.id === "historical-minimum");
    if (minimumSample?.reason) {
      messages.push(minimumSample.reason + ".");
    } else if (/fewer than three historical fixtures/i.test(otherReasons.join(" ")) &&
        !card.marketReasons?.some(item => item.id === "upstream-avoid")) {
      messages.push("There were fewer than three past games to assess this pick.");
    } else {
      messages.push(rejection({...card, eligibilityReasons: otherReasons}));
    }
  }
  return messages.join(" ");
}

function explainAvoid(rec, candidates) {
  const [type, selection] = (rec.proposedBetLabel || "").split(" – ");
  const bet = {...(rec.proposedSelection || {BET_TYPE:type, BET_SELECTION:selection})};
  const compact = String(bet.BET_SELECTION || "").replace(/\s/g, "");
  if (/^(1x|x1|2x|x2|12)$/i.test(compact)) bet.BET_SELECTION = compact;
  const draw = /^(draw|x)$/i.test(String(bet.BET_SELECTION || "").trim());
  const matches = draw ? [] : candidates.filter(card =>
    !card.stakeEligible && card.recommendation?.bet &&
    getProposedBetVerdict(bet, card, rec.home_team, rec.away_team, teamsMatch)?.category === "Agree"
  );
  const chosen = matches.length === 1 ? matches[0] : null;
  const straight = chosen?.type === "Straight Win";
  const team = chosen?.teamForBet || chosen?.recommendation.bet;
  const cover = straight && candidates.find(card => card.type === "Double Chance" &&
    !card.stakeEligible && card.teamForBet === team);
  const name = straight ? team + " to win" : chosen?.recommendation.bet;
  const reason = chosen ? name + " was ruled out. " + explainRejection(chosen)
    : "No market passed all checks. No separate rejection reason is available for your exact selection.";
  return {
    title: "Skip this fixture",
    meaning: "No market passed all the checks.",
    coverNote: cover ? [cover.recommendation.bet, explainRejection(cover)] : null,
    sections: [
      ["Why skip it?", reason],
      ["Your selection", "Skipping this fixture doesn’t predict a loss."],
      ["Supporting evidence", chosen ? history(chosen) : "No matching market was recorded."],
    ],
  };
}

export function explainPick(rec, hero, candidates) {
  const pick = hero.recommendation.bet;
  if (pick === "AVOID") return explainAvoid(rec, candidates);
  const other = candidates.find(c => !c.stakeEligible && c.recommendation?.bet && c.recommendation.bet !== pick);
  const team = hero.teamForBet || pick.replace(/ or draw$/i, "");
  const home = team === rec.home_team;
  const opponent = home ? rec.away_team : rec.home_team;
  const side = formRecord(rec.recentFormData, home ? "home" : "away");
  const rival = formRecord(rec.recentFormData, home ? "away" : "home");
  const goals = pick.match(/^(over|under) (\d+)\.5/i);
  const dc = hero.type === "Double Chance";
  let title = pick, meaning, risk, why;
  if (goals) {
    const over = goals[1].toLowerCase() === "over";
    const limit = Number(goals[2]);
    const low = `${limit} or fewer goals`, high = `${limit + 1} or more goals`;
    title = `${over ? "Over" : "Under"} ${limit}.5 goals`;
    meaning = `Needs ${over ? high : low} between both teams.`;
    risk = `A finish with ${over ? low : high} loses this pick.`;
    why = "The engine ranked the combined goal total highest among the options that passed its checks. Either team can score.";
  } else if (hero.type === "Double Chance 12") {
    title = "Either team to win (12)";
    meaning = "A win for either side counts.";
    risk = "Any draw loses this pick, including 0–0.";
    why = "The past games had few enough draws to qualify. You don’t need to predict which team wins.";
  } else {
    title = dc ? `${team} or Draw (${home ? "1X" : "X2"})` : `${team} to win`;
    meaning = dc ? `Wins if ${team} win or draw.` : `${team} need to win outright.`;
    risk = dc ? `A win for ${opponent || "the other side"} loses this pick.` :
      `A draw or a win for ${opponent || "the other side"} loses this pick.`;
    const period = rec.recentFormData?.formSource === "previous_season" ? " from the previous season" : "";
    const record = side.losses === 0 ? `went unbeaten with ${side.wins} wins` : `won ${side.wins} of ${side.total}`;
    why = side.total ? `Across the ${side.total} games shown${period}, ${team} ${record}.` : "";
    if (rival.total && opponent) why += ` ${opponent} lost ${rival.losses} of ${rival.total}.`;
    const table = rec.standingsContext;
    if (table && opponent) {
      const lead = home ? table.homeLead : -table.homeLead;
      const gap = Math.abs(lead);
      const difference = lead ? `${gap} point${gap === 1 ? "" : "s"} ${lead > 0 ? "ahead of" : "behind"}` : "level on points with";
      why += ` ${team} sit ${difference} ${opponent}.`;
    }
    if (hero.rankingChange) why = hero.selectionReason + (why ? " " + why : "");
    else if (!why || !dc) why += dc ? " This pick ranked highest among the options that passed all checks." :
      " The outright win ranked highest among qualifying picks and passed the odds check.";
    if (rival.wins && opponent) risk += ` ${opponent} won ${rival.wins} of the ${rival.total} games shown.`;
  }
  const verdict = rec.proposedBetVerdict?.category;
  const label = rec.proposedBetLabel;
  const straight = candidates.find(c => c.type === "Straight Win" && c.recommendation?.bet === team);
  let comparison = verdict === "Agree" ? "You and the engine picked the same outcome." :
    label ? `You picked ${label}. ${meaning}` : "No original selection was recorded.";
  if (dc && verdict === "Compatible selection" && /home win|away win|^win\b/i.test(label)) {
    comparison = `Your pick needs ${team} to win. A draw also wins the double chance.`;
    if (straight && !straight.stakeEligible) comparison += ` The outright win was ruled out. ${rejection(straight)}`;
  } else if (goals && verdict === "Different market") {
    comparison = `You picked ${label}. The engine’s pick depends only on total goals, regardless of who wins.`;
  }
  if (hero.stakeEligible && hero.riskLevel === "High")
    risk += " The overall risk is too high for the ticket.";
  if (hero.oddsTrapWarning?.isTrap)
    risk += " The win odds look unusually long given the standings and form.";
  const higher = other && other.recommendation.modelScore > hero.recommendation.modelScore;
  if (higher) why += ` ${other.recommendation.bet} scored higher but was ruled out. ${rejection(other)}`;
  return {title, meaning, sections: [
    ["Why this pick?", why.trim()], ["How it compares with your pick", comparison],
    ["What could go wrong?", risk], ["Supporting evidence", history(hero)],
  ]};
}

export function rankingNote(rec, hero, candidates) {
  if (hero.rankingChange) return ["Ranking adjusted", hero.selectionReason];
  if (!["12", "Under 4.5"].includes(hero.marketKey) || !rec.winOdds) return null;
  const [home, away] = rec.winOdds.map(Number);
  if (![home, away].every(n => Number.isFinite(n) && n > 1) || home === away)
    return ["No clear favourite", "The win odds were missing, invalid or equal. The original pick stays first."];
  const key = home < away ? "1X" : "X2";
  const cover = candidates.find(card => card.marketKey === key);
  if (!cover || cover.stakeEligible) return null;
  const title = "Why wasn’t " + cover.recommendation.bet + " selected?";
  const score = cover.recommendation.modelScore;
  const minimum = cover.minimumScore ?? 70;
  return [title, Number.isFinite(score) && score < minimum
    ? "It scored " + score.toFixed(1) + ", below the minimum of " + minimum + " for " + key + "."
    : rejection(cover)];
}
