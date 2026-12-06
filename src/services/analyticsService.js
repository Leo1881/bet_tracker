import { fixtureKey, buildHistoricalMatchHistory } from "./historicalMatchService";
/**
 * Analytics Service
 * Handles analytics functions for league, country, and team performance analysis
 */

/**
 * Get league analytics from betting data
 * @param {Array} deduplicatedBets - Array of deduplicated bets
 * @returns {Array} Array of league analytics data
 */
export const getLeagueAnalytics = (deduplicatedBets) => {
  const leagues = {};
  deduplicatedBets.forEach((bet) => {
    const leagueName = bet.LEAGUE;
    const countryName = bet.COUNTRY;
    if (!leagueName) return;

    // Skip header row data
    const lowerLeagueName = leagueName.toLowerCase();
    if (lowerLeagueName === "league" || lowerLeagueName === "leagues") {
      return;
    }

    // Create a unique key combining league and country
    const leagueKey = `${leagueName} (${countryName || "Unknown"})`;

    if (!leagues[leagueKey]) {
      leagues[leagueKey] = {
        league: leagueName,
        country: countryName || "Unknown",
        wins: 0,
        losses: 0,
        pending: 0,
        totalOdds: 0,
        betCount: 0,
      };
    }

    if (bet.RESULT?.toLowerCase().includes("win")) leagues[leagueKey].wins++;
    else if (bet.RESULT?.toLowerCase().includes("loss"))
      leagues[leagueKey].losses++;
    else if (bet.RESULT?.toLowerCase().includes("pending"))
      leagues[leagueKey].pending++;

    // Calculate average odds
    const odds1 = parseFloat(bet.ODDS_1) || 0;
    const odds2 = parseFloat(bet.ODDS_2) || 0;
    const oddsX = parseFloat(bet.ODDS_X) || 0;
    if (odds1 > 0 || odds2 > 0 || oddsX > 0) {
      const validOdds = [odds1, odds2, oddsX].filter((odds) => odds > 0);
      leagues[leagueKey].totalOdds +=
        validOdds.reduce((sum, odds) => sum + odds, 0) / validOdds.length;
      leagues[leagueKey].betCount++;
    }
  });

  return Object.entries(leagues)
    .map(([leagueKey, stats]) => ({
      league: stats.league,
      country: stats.country,
      leagueDisplay: leagueKey, // Full display name
      ...stats,
      total: stats.wins + stats.losses + stats.pending,
      winRate:
        stats.wins + stats.losses > 0
          ? ((stats.wins / (stats.wins + stats.losses)) * 100).toFixed(1)
          : 0,
      avgOdds:
        stats.betCount > 0 ? (stats.totalOdds / stats.betCount).toFixed(2) : 0,
    }))
    .filter((league) => league.total >= 5) // Only show leagues with 5+ bets for statistical reliability
    .sort((a, b) => parseFloat(b.winRate) - parseFloat(a.winRate));
};

/**
 * Get country analytics from betting data
 * @param {Array} deduplicatedBets - Array of deduplicated bets
 * @returns {Array} Array of country analytics data
 */
export const getCountryAnalytics = (deduplicatedBets) => {
  const countries = {};
  deduplicatedBets.forEach((bet) => {
    const countryName = bet.COUNTRY;
    if (!countryName) return;

    // Skip header row data
    const lowerCountryName = countryName.toLowerCase();
    if (lowerCountryName === "country" || lowerCountryName === "countries") {
      return;
    }

    if (!countries[countryName]) {
      countries[countryName] = {
        wins: 0,
        losses: 0,
        pending: 0,
        totalOdds: 0,
        betCount: 0,
      };
    }

    if (bet.RESULT?.toLowerCase().includes("win"))
      countries[countryName].wins++;
    else if (bet.RESULT?.toLowerCase().includes("loss"))
      countries[countryName].losses++;
    else if (bet.RESULT?.toLowerCase().includes("pending"))
      countries[countryName].pending++;

    // Calculate average odds
    const odds1 = parseFloat(bet.ODDS_1) || 0;
    const odds2 = parseFloat(bet.ODDS_2) || 0;
    const oddsX = parseFloat(bet.ODDS_X) || 0;
    if (odds1 > 0 || odds2 > 0 || oddsX > 0) {
      const validOdds = [odds1, odds2, oddsX].filter((odds) => odds > 0);
      countries[countryName].totalOdds +=
        validOdds.reduce((sum, odds) => sum + odds, 0) / validOdds.length;
      countries[countryName].betCount++;
    }
  });

  return Object.entries(countries)
    .map(([country, stats]) => ({
      country,
      ...stats,
      total: stats.wins + stats.losses + stats.pending,
      winRate:
        stats.wins + stats.losses > 0
          ? ((stats.wins / (stats.wins + stats.losses)) * 100).toFixed(1)
          : 0,
      avgOdds:
        stats.betCount > 0 ? (stats.totalOdds / stats.betCount).toFixed(2) : 0,
    }))
    .filter((country) => country.total >= 5) // Only show countries with 5+ bets for statistical reliability
    .sort((a, b) => parseFloat(b.winRate) - parseFloat(a.winRate));
};

/**
 * Map raw BET_TYPE to display category for stats
 * @param {string} betType - Raw bet type from data
 * @returns {string} Display category
 */
const mapBetTypeToCategory = (betType) => {
  const t = (betType || "").toLowerCase();
  if (t.includes("double chance")) return "Double Chance";
  if (t.includes("over") || t.includes("under")) return "Over/Under";
  if (t.includes("win") || t === "" || !t) return "Straight Win";
  return betType || "Other";
};

/**
 * Get new stats cards: current form, best bet type, longest win streak, leagues to avoid
 * @param {Array} deduplicatedBets - Array of deduplicated bets
 * @returns {Object} Stats for the 4 new cards
 */
export const getNewStatsCards = (deduplicatedBets) => {
  const betsWithResult = (deduplicatedBets || []).filter(
    (b) => b.RESULT && (b.RESULT.toLowerCase().includes("win") || b.RESULT.toLowerCase().includes("loss"))
  );

  // 1. Current form - last 20 bets, win rate
  const last20 = [...betsWithResult]
    .sort((a, b) => new Date(b.DATE) - new Date(a.DATE))
    .slice(0, 20);
  const currentFormWins = last20.filter((b) => b.RESULT?.toLowerCase().includes("win")).length;
  const currentForm = {
    winRate: last20.length > 0 ? ((currentFormWins / last20.length) * 100).toFixed(1) : 0,
    sampleSize: last20.length,
  };

  // 2. Best bet type - group by category, min 5 bets, highest win rate
  const betTypeGroups = {};
  betsWithResult.forEach((bet) => {
    const cat = mapBetTypeToCategory(bet.BET_TYPE);
    if (!betTypeGroups[cat]) betTypeGroups[cat] = { wins: 0, total: 0 };
    betTypeGroups[cat].total++;
    if (bet.RESULT?.toLowerCase().includes("win")) betTypeGroups[cat].wins++;
  });
  const bestBetType = Object.entries(betTypeGroups)
    .filter(([, s]) => s.total >= 5)
    .map(([name, s]) => ({
      name,
      winRate: ((s.wins / s.total) * 100).toFixed(1),
      total: s.total,
    }))
    .sort((a, b) => parseFloat(b.winRate) - parseFloat(a.winRate))[0] || null;

  // 3. Longest win streak - bets sorted by date
  const sortedByDate = [...betsWithResult].sort((a, b) => new Date(a.DATE) - new Date(b.DATE));
  let maxStreak = 0;
  let currentStreak = 0;
  sortedByDate.forEach((bet) => {
    if (bet.RESULT?.toLowerCase().includes("win")) {
      currentStreak++;
      maxStreak = Math.max(maxStreak, currentStreak);
    } else {
      currentStreak = 0;
    }
  });

  // 4. League to avoid - worst league by win rate (min 5 bets); highlight if <40%
  const leagueStats = {};
  betsWithResult.forEach((bet) => {
    const key = `${bet.LEAGUE || "Unknown"} (${bet.COUNTRY || "Unknown"})`;
    if (!leagueStats[key]) leagueStats[key] = { wins: 0, total: 0, league: bet.LEAGUE, country: bet.COUNTRY };
    leagueStats[key].total++;
    if (bet.RESULT?.toLowerCase().includes("win")) leagueStats[key].wins++;
  });
  const allLeagues = Object.entries(leagueStats)
    .filter(([, s]) => s.total >= 5)
    .map(([key, s]) => ({
      leagueDisplay: key,
      league: s.league,
      country: s.country,
      winRate: ((s.wins / s.total) * 100).toFixed(1),
      total: s.total,
      isAvoid: (s.wins / s.total) * 100 < 40,
    }))
    .sort((a, b) => parseFloat(a.winRate) - parseFloat(b.winRate));

  const leaguesToAvoid = allLeagues[0] || null;

  return {
    currentForm,
    bestBetType,
    longestWinStreak: maxStreak,
    leaguesToAvoid,
  };
};

/**
 * Get best performers across leagues and countries
 * @param {Array} leagueAnalytics - Array of league analytics data
 * @param {Array} countryAnalytics - Array of country analytics data
 * @returns {Object} Object containing best and worst performers
 */
export const getBestPerformers = (leagueAnalytics, countryAnalytics) => {
  // Define major leagues for priority consideration
  const majorLeagues = [
    "Premier League",
    "La Liga",
    "Bundesliga",
    "Serie A",
    "Ligue 1",
    "Champions League",
    "Europa League",
    "Conference League",
  ];

  // Find best league - prioritize major leagues with good performance
  const bestLeague =
    leagueAnalytics
      .filter((league) => league.total >= 3) // Minimum 3 bets for "best" consideration
      .sort((a, b) => {
        // Check if leagues are major leagues
        const aIsMajor = majorLeagues.some((major) =>
          a.league.toLowerCase().includes(major.toLowerCase())
        );
        const bIsMajor = majorLeagues.some((major) =>
          b.league.toLowerCase().includes(major.toLowerCase())
        );

        // Major leagues get priority if they have decent win rates
        if (aIsMajor && !bIsMajor && parseFloat(a.winRate) >= 50) return -1;
        if (!aIsMajor && bIsMajor && parseFloat(b.winRate) >= 50) return 1;

        // If both are major or both are minor, sort by win rate
        const winRateDiff = parseFloat(b.winRate) - parseFloat(a.winRate);
        if (Math.abs(winRateDiff) > 5) return winRateDiff;

        // If win rates are close, prefer major leagues, then more bets
        if (aIsMajor && !bIsMajor) return -1;
        if (!aIsMajor && bIsMajor) return 1;
        return b.total - a.total;
      })[0] ||
    leagueAnalytics[0] ||
    {};

  // Find worst league - prioritize leagues with poor performance and enough bets
  const worstLeague =
    leagueAnalytics
      .filter((league) => league.total >= 3) // Minimum 3 bets for "worst" consideration
      .sort((a, b) => {
        // Sort by win rate (ascending - lowest first)
        const winRateDiff = parseFloat(a.winRate) - parseFloat(b.winRate);
        if (Math.abs(winRateDiff) > 5) return winRateDiff;

        // If win rates are close, prefer leagues with more bets (more significant)
        return b.total - a.total;
      })[0] ||
    leagueAnalytics[leagueAnalytics.length - 1] ||
    {};

  // Find best country - prioritize countries with consistent performance across multiple leagues
  const bestCountry =
    countryAnalytics
      .filter((country) => country.total >= 5) // Higher threshold for countries (more bets needed)
      .sort((a, b) => {
        // First sort by win rate (descending)
        const winRateDiff = parseFloat(b.winRate) - parseFloat(a.winRate);
        if (Math.abs(winRateDiff) > 10) return winRateDiff; // Higher threshold for countries

        // If win rates are close, prefer countries with more bets (more diverse betting)
        return b.total - a.total;
      })[0] ||
    countryAnalytics[0] ||
    {};

  const worstCountry = countryAnalytics[countryAnalytics.length - 1] || {};

  // Find league with most bets
  const mostBetsLeague = leagueAnalytics.reduce(
    (max, current) => (current.total > max.total ? current : max),
    { total: 0 }
  );

  // Find highest average odds
  const highestOddsLeague = leagueAnalytics.reduce(
    (max, current) =>
      parseFloat(current.avgOdds) > parseFloat(max.avgOdds) ? current : max,
    { avgOdds: 0 }
  );

  return {
    bestLeague,
    worstLeague,
    bestCountry,
    worstCountry,
    mostBetsLeague,
    highestOddsLeague,
  };
};

/**
 * Get head-to-head data between teams
 * @param {Array} deduplicatedBets - Array of deduplicated bets
 * @returns {Array} Array of head-to-head matchup data
 */
export const getHeadToHeadData = (deduplicatedBets) => {
  const headToHeadMap = new Map();

  // Process all bets to find matchups
  // Use deduplicated bets to avoid counting multiple tickets for the same game
  deduplicatedBets.forEach((bet) => {
    const country = bet.COUNTRY?.toLowerCase() || "";
    const league = bet.LEAGUE?.toLowerCase() || "";
    const homeTeam = bet.HOME_TEAM?.toLowerCase() || "";
    const awayTeam = bet.AWAY_TEAM?.toLowerCase() || "";
    const result = bet.RESULT?.toLowerCase() || "";

    if (!homeTeam || !awayTeam) return;

    // Only include bets with actual results (Win or Loss)
    const hasResult = result.includes("win") || result.includes("loss");
    if (!hasResult) return;

    // Create matchup key
    const sortedTeams = [homeTeam, awayTeam].sort();
    const matchupKey = `${country}-${league}-${sortedTeams[0]}-${sortedTeams[1]}`;

    if (!headToHeadMap.has(matchupKey)) {
      headToHeadMap.set(matchupKey, {
        country: bet.COUNTRY,
        league: bet.LEAGUE,
        team1: sortedTeams[0],
        team2: sortedTeams[1],
        bets: [],
        totalBets: 0,
        wins: 0,
        losses: 0,
        winRate: 0,
      });
    }

    const matchup = headToHeadMap.get(matchupKey);
    matchup.bets.push({
      date: bet.DATE,
      homeTeam: bet.HOME_TEAM,
      awayTeam: bet.AWAY_TEAM,
      betType: bet.BET_TYPE,
      betSelection: bet.BET_SELECTION,
      teamIncluded: bet.TEAM_INCLUDED,
      result: bet.RESULT,
      odds1: bet.ODDS1,
      odds2: bet.ODDS2,
    });

    matchup.totalBets++;
    if (result.includes("win")) {
      matchup.wins++;
    } else if (result.includes("loss")) {
      matchup.losses++;
    }

    matchup.winRate =
      matchup.wins + matchup.losses > 0
        ? ((matchup.wins / (matchup.wins + matchup.losses)) * 100).toFixed(1)
        : 0;
  });

  // Convert to array and filter out matchups with only one bet
  return Array.from(headToHeadMap.values())
    .filter((matchup) => matchup.totalBets > 1)
    .sort((a, b) => b.totalBets - a.totalBets);
};

/**
 * Calculate Wilson Score confidence interval for statistical accuracy
 * @param {number} wins - Number of wins
 * @param {number} total - Total number of completed bets
 * @returns {number} Wilson Score (0-1)
 */
const calculateWilsonScore = (wins, total) => {
  if (total === 0) return 0;

  const n = total;
  const p = wins / total;
  const z = 1.96; // 95% confidence level

  return (
    (p +
      (z * z) / (2 * n) -
      z * Math.sqrt((p * (1 - p) + (z * z) / (4 * n)) / n)) /
    (1 + (z * z) / n)
  );
};

/**
 * Slip date from BET_ID prefix: "2026/08/15 - 591" → 15 Aug 2026.
 * Prefers BET_ID over DATE (DATE is often unreliable in Sheet1).
 * @param {object} bet
 * @returns {Date|null}
 */
export const parseSlipDateFromBetId = (bet) => {
  const betId = String(bet?.BET_ID ?? bet?.bet_id ?? "").trim();
  const idMatch = betId.match(/^(\d{4})\/(\d{2})\/(\d{2})/);
  if (!idMatch) return null;
  const d = new Date(
    Number(idMatch[1]),
    Number(idMatch[2]) - 1,
    Number(idMatch[3]),
    12,
  );
  return Number.isNaN(d.getTime()) ? null : d;
};

/**
 * Recency weight for Top Teams scoring.
 * ≤30 days = 1.0, ≤90 days = 0.5, older/unknown = 0.25
 * @param {Date|null} betDate
 * @param {Date} [anchor] - usually newest slip date in the dataset (not wall-clock today)
 * @returns {number}
 */
export const getRecencyWeight = (betDate, anchor = new Date()) => {
  if (!betDate || Number.isNaN(betDate.getTime())) return 0.25;
  const days =
    (anchor.getTime() - betDate.getTime()) / (1000 * 60 * 60 * 24);
  if (days < 0) return 1;
  if (days <= 30) return 1;
  if (days <= 90) return 0.5;
  return 0.25;
};

/**
 * Newest parseable BET_ID slip date in a bet list (anchor for recency).
 * @param {Array} bets
 * @returns {Date}
 */
export const getNewestSlipDate = (bets) => {
  let newest = null;
  for (const bet of bets || []) {
    const d = parseSlipDateFromBetId(bet);
    if (d && (!newest || d > newest)) newest = d;
  }
  return newest || new Date();
};

/**
 * Get top performing teams
 * @param {Array} deduplicatedBets - Array of deduplicated bets
 * @returns {Array} Array of top performing teams
 */
export const getTopTeams = (deduplicatedBets) => {
  const teamStats = new Map();
  const teamBets = new Map(); // Store all bets for each team to sort by date
  // Anchor to newest BET_ID in the data so decay works even if sheet lags calendar today
  const anchorDate = getNewestSlipDate(deduplicatedBets);

  // First pass: collect all bets for each team
  // Support both uppercase (app convention) and lowercase (DB/some sheets)
  deduplicatedBets.forEach((bet) => {
    const teamIncluded = bet.TEAM_INCLUDED ?? bet.team_included;
    const homeTeam = bet.HOME_TEAM ?? bet.home_team;
    const awayTeam = bet.AWAY_TEAM ?? bet.away_team;
    const country = bet.COUNTRY ?? bet.country;
    const league = bet.LEAGUE ?? bet.league;
    const betType = bet.BET_TYPE ?? bet.bet_type ?? "Unknown";

    // Use TEAM_INCLUDED if available, otherwise use HOME_TEAM or AWAY_TEAM
    let teamToAnalyze = teamIncluded || homeTeam || awayTeam;

    if (!teamToAnalyze || !country || !league) return;

    // Handle Over/Under bets - use the actual team name instead of bet type
    if (
      teamToAnalyze === "Over 1.5" ||
      teamToAnalyze === "Over 0.5" ||
      teamToAnalyze === "Under 1.5" ||
      teamToAnalyze === "Under 0.5" ||
      teamToAnalyze.includes("Over") ||
      teamToAnalyze.includes("Under")
    ) {
      // For Over/Under bets, use the team from HOME_TEAM or AWAY_TEAM
      teamToAnalyze = homeTeam || awayTeam;
    }

    if (!teamToAnalyze) return;

    // Create unique key for team + country + league combination
    const teamKey = `${teamToAnalyze.toLowerCase()}_${country.toLowerCase()}_${league.toLowerCase()}`;

    // Initialize team stats
    if (!teamStats.has(teamKey)) {
      teamStats.set(teamKey, {
        teamName: teamToAnalyze,
        country: country,
        league: league,
        totalBets: 0,
        wins: 0,
        losses: 0,
        recentWins: 0,
        recentBets: 0,
        winRate: 0,
        recentWinRate: 0,
        weightedWins: 0,
        weightedTotal: 0,
        lastBetDate: null,
        betTypes: {}, // Add bet type tracking
        teamKey: teamKey, // Store the team key for later use
      });
    }

    // Store bet for later sorting
    if (!teamBets.has(teamKey)) {
      teamBets.set(teamKey, []);
    }
    teamBets.get(teamKey).push(bet);

    const team = teamStats.get(teamKey);
    const result = (bet.RESULT ?? bet.result ?? "").toLowerCase();
    const slipDate = parseSlipDateFromBetId(bet);
    const weight = getRecencyWeight(slipDate, anchorDate);

    // Only count settled bets (win/loss) in totalBets so ranking and stats are accurate
    if (result.includes("win")) {
      team.totalBets++;
      team.wins++;
      team.weightedWins += weight;
      team.weightedTotal += weight;
    } else if (result.includes("loss")) {
      team.totalBets++;
      team.losses++;
      team.weightedTotal += weight;
    }

    // Track bet types
    if (!team.betTypes[betType]) {
      team.betTypes[betType] = {
        wins: 0,
        losses: 0,
        total: 0,
        totalWithResult: 0,
      };
    }
    if (result.includes("win") || result.includes("loss")) {
      team.betTypes[betType].total++;
    }
    if (result.includes("win")) {
      team.betTypes[betType].wins++;
      team.betTypes[betType].totalWithResult++;
    } else if (result.includes("loss")) {
      team.betTypes[betType].losses++;
      team.betTypes[betType].totalWithResult++;
    }

    // Track last slip date from BET_ID
    if (slipDate && (!team.lastBetDate || slipDate > team.lastBetDate)) {
      team.lastBetDate = slipDate;
    }
  });

  // Second pass: calculate recent performance from last 10 GAMES (not bets)
  // Using games avoids skew: 1 loss with 3 bets shouldn't count 3x vs 1 win with 1 bet
  teamBets.forEach((bets, teamKey) => {
    const team = teamStats.get(teamKey);
    if (!team) return;

    // Group settled bets by game (date + home + away)
    const gamesMap = new Map();
    bets
      .filter((b) => {
        const result = (b.RESULT ?? b.result ?? "").toLowerCase();
        return result.includes("win") || result.includes("loss");
      })
      .forEach((bet) => {
        const date = bet.DATE ?? bet.date ?? bet.Date;
        const gameKey = fixtureKey({
          DATE: date,
          COUNTRY: bet.COUNTRY ?? bet.country,
          LEAGUE: bet.LEAGUE ?? bet.league,
          HOME_TEAM: bet.HOME_TEAM ?? bet.home_team,
          AWAY_TEAM: bet.AWAY_TEAM ?? bet.away_team,
        });
        if (!gameKey) return;
        const matchDate = new Date(date);
        if (!Number.isFinite(matchDate.getTime())) return;
        if (!gamesMap.has(gameKey)) {
          gamesMap.set(gameKey, { date: matchDate, bets: [] });
        }
        gamesMap.get(gameKey).bets.push(bet);
      });

    // Preserve bet-level totals while exposing separate fixture and selection evidence.
    team.uniqueFixtures = gamesMap.size;
    team.uniqueSelections = 0;
    team.uniqueSelectionWins = 0;
    team.uniqueSelectionLosses = 0;
    team.conflictingSelections = 0;
    for (const game of gamesMap.values()) {
      const selections = new Map();
      for (const bet of game.bets) {
        const type = String(bet.BET_TYPE ?? bet.bet_type ?? "").trim().toLowerCase();
        const selection = String(bet.BET_SELECTION ?? bet.bet_selection ?? "").trim().toLowerCase().replace(/\s+/g, "");
        if (!type || !selection) continue;
        const key = JSON.stringify([type, selection]);
        if (!selections.has(key)) selections.set(key, new Set());
        const result = String(bet.RESULT ?? bet.result ?? "").toLowerCase();
        selections.get(key).add(result.includes("win") ? "win" : "loss");
      }
      for (const outcomes of selections.values()) {
        if (outcomes.size !== 1) { team.conflictingSelections++; continue; }
        team.uniqueSelections++;
        if (outcomes.has("win")) team.uniqueSelectionWins++;
        else team.uniqueSelectionLosses++;
      }
    }
    team.uniqueSelectionWinRate = team.uniqueSelections
      ? Number((100 * team.uniqueSelectionWins / team.uniqueSelections).toFixed(1))
      : 0;

    // Sort games by match date (newest first), take last 10 games
    const last10Games = Array.from(gamesMap.values())
      .sort((a, b) => b.date - a.date)
      .slice(0, 10);

    let recentWins = 0;
    last10Games.forEach((game) => {
      // Game = win if any bet won, loss if all lost
      const hasWin = game.bets.some((b) =>
        (b.RESULT ?? b.result ?? "").toLowerCase().includes("win")
      );
      if (hasWin) recentWins++;
    });

    team.recentBets = last10Games.length;
    team.recentWins = recentWins;

    // Calculate win rates (raw + recency-weighted)
    const totalBetsWithResult = team.wins + team.losses;
    team.winRate =
      totalBetsWithResult > 0
        ? parseFloat(((team.wins / totalBetsWithResult) * 100).toFixed(1))
        : 0;
    team.recentWinRate =
      team.recentBets > 0
        ? parseFloat(((team.recentWins / team.recentBets) * 100).toFixed(1))
        : 0;
    team.weightedWinRate =
      team.weightedTotal > 0
        ? parseFloat(((team.weightedWins / team.weightedTotal) * 100).toFixed(1))
        : team.winRate;
  });

  // Convert to array and calculate composite score
  const teamsArray = Array.from(teamStats.values() || [])
    .filter((team) => team && team.totalBets >= 10) // Only teams with at least 10 settled bets
    .map((team) => {
      // Wilson on recency-weighted wins/total so old hot streaks fade
      const wilsonScore = calculateWilsonScore(
        team.weightedWins || 0,
        team.weightedTotal || 0
      );
      const wilsonWinRate = wilsonScore * 100; // Convert to percentage

      // Calculate composite score using Wilson Score (win rate 50%, total wins 30%, recent performance 20%)
      const winRateScore = wilsonWinRate * 0.5;
      const totalWinsScore = Math.min((team.wins || 0) * 2, 100) * 0.3; // Cap at 50 wins
      const recentPerformanceScore = (team.recentWinRate || 0) * 0.2;

      // Add volume bonus for statistical reliability (more bets = more reliable)
      const volumeBonus = Math.min(team.totalBets * 0.2, 5); // Max 5 point bonus for 25+ bets

      // Calculate bet type specialization bonus
      let betTypeBonus = 0;
      if (team.betTypes && Object.keys(team.betTypes).length > 0) {
        // Find the best performing bet type for this team
        const bestBetType = Object.entries(team.betTypes)
          .filter(([_, stats]) => stats.totalWithResult >= 3) // At least 3 bets with results
          .map(([betType, stats]) => ({
            betType,
            winRate:
              stats.totalWithResult > 0
                ? (stats.wins / stats.totalWithResult) * 100
                : 0,
            volume: stats.totalWithResult,
          }))
          .sort((a, b) => b.winRate - a.winRate)[0];

        if (bestBetType && bestBetType.winRate > 60) {
          // Give bonus for teams that excel at specific bet types
          betTypeBonus = Math.min((bestBetType.winRate - 60) * 0.1, 5); // Max 5 point bonus
        }
      }

      const compositeScore =
        winRateScore +
        totalWinsScore +
        recentPerformanceScore +
        betTypeBonus +
        volumeBonus;

      // Generate bet type breakdown - sort by Wilson score (win rate + volume)
      const betTypeBreakdown = Object.entries(team.betTypes || {})
        .map(([betType, stats]) => ({
          betType,
          wins: stats.wins,
          losses: stats.losses,
          total: stats.total,
          totalWithResult: stats.totalWithResult,
          winRate:
            stats.totalWithResult > 0
              ? ((stats.wins / stats.totalWithResult) * 100).toFixed(1)
              : "0.0",
          wilsonScore:
            stats.totalWithResult > 0
              ? calculateWilsonScore(stats.wins, stats.totalWithResult) * 100
              : 0,
        }))
        .filter((bt) => bt.totalWithResult > 0) // Only show bet types with results
        .sort((a, b) => b.wilsonScore - a.wilsonScore); // Best by Wilson (win rate + volume)

      return {
        ...team,
        team: team.teamName, // Map teamName to team for compatibility
        total: team.totalBets, // Map totalBets to total for compatibility
        compositeScore,
        wilsonWinRate, // Recency-weighted Wilson for ranking
        betTypeBreakdown, // Add the breakdown data
        individualBets: teamBets.get(team.teamKey) || [], // Add individual bet data for charts
      };
    })
    .sort((a, b) => (b.compositeScore || 0) - (a.compositeScore || 0));

  return teamsArray || [];
};

/** Collapse Sheet1 BET_TYPE into SW / DC / O-U */
const categorizeMarket = (betType) => {
  const t = String(betType ?? "").toLowerCase();
  if (t.includes("double chance")) return "Double Chance";
  if (t.includes("over") || t.includes("under")) return "Over/Under";
  if (t.includes("win") || !t) return "Straight Win";
  return "Other";
};

/** Must have a settled bet within this many days of the newest slip to stay on Top Teams. */
export const TOP_TEAMS_ACTIVE_WITHIN_DAYS = 90;

/**
 * Top teams ranked by their BEST market (SW / DC / O-U) rating — one row per team+league.
 * Avoids DC wins inflating overall hit rate. Default list for Top Teams tab.
 * @param {Array} deduplicatedBets
 * @param {{ minSettled?: number, limit?: number, forceMarket?: string|null, activeWithinDays?: number }} [opts]
 *   forceMarket: if set (e.g. "Straight Win"), rank only on that market
 *   activeWithinDays: drop teams with no settled bet in this window (default 90)
 * @returns {Array}
 */
export const getTopTeamsByBestMarket = (
  deduplicatedBets,
  {
    minSettled = 10,
    limit = 60,
    forceMarket = null,
    activeWithinDays = TOP_TEAMS_ACTIVE_WITHIN_DAYS,
  } = {},
) => {
  const anchorDate = getNewestSlipDate(deduplicatedBets);
  const junk = /^(over|under)\s*[\d.]+$/i;
  const activeMs = activeWithinDays * 24 * 60 * 60 * 1000;

  /** @type {Map<string, object>} teamKey|market → stats */
  const marketStats = new Map();
  /** @type {Map<string, object[]>} teamKey → all settled bets */
  const teamBets = new Map();
  /** @type {Map<string, Date>} teamKey → newest settled slip date */
  const teamLastSlip = new Map();

  for (const bet of deduplicatedBets || []) {
    const result = String(bet.RESULT ?? bet.result ?? "").toLowerCase();
    if (!result.includes("win") && !result.includes("loss")) continue;

    let team =
      String(bet.TEAM_INCLUDED ?? bet.team_included ?? "").trim() ||
      String(bet.HOME_TEAM ?? bet.home_team ?? "").trim() ||
      String(bet.AWAY_TEAM ?? bet.away_team ?? "").trim();
    if (!team || junk.test(team)) {
      team = String(
        bet.HOME_TEAM ?? bet.home_team ?? bet.AWAY_TEAM ?? bet.away_team ?? "",
      ).trim();
    }

    const country = String(bet.COUNTRY ?? bet.country ?? "").trim();
    const league = String(bet.LEAGUE ?? bet.league ?? "").trim();
    if (!country || !league) continue;

    const market = categorizeMarket(bet.BET_TYPE ?? bet.bet_type);
    if (market === "Other") continue;
    if (forceMarket && market !== forceMarket) continue;

    // Goals selections describe the fixture, not just the selected team.
    const participants = market === "Over/Under"
      ? [bet.HOME_TEAM ?? bet.home_team, bet.AWAY_TEAM ?? bet.away_team]
      : [team];
    const teams = new Map();
    for (const participant of participants) {
      const name = String(participant ?? "").trim();
      if (name && !junk.test(name)) teams.set(name.toLowerCase(), name);
    }
    for (const team of teams.values()) {
      const teamKey = `${team.toLowerCase()}_${country.toLowerCase()}_${league.toLowerCase()}`;
      const marketKey = `${teamKey}|${market}`;
      const slipDate = parseSlipDateFromBetId(bet);

      if (!teamBets.has(teamKey)) teamBets.set(teamKey, []);
      teamBets.get(teamKey).push(bet);

      if (slipDate) {
        const prev = teamLastSlip.get(teamKey);
        if (!prev || slipDate > prev) teamLastSlip.set(teamKey, slipDate);
      }

      if (!marketStats.has(marketKey)) {
        marketStats.set(marketKey, {
          teamName: team,
          country,
          league,
          teamKey,
          market,
          wins: 0,
          losses: 0,
          weightedWins: 0,
          weightedTotal: 0,
          games: new Map(),
        });
      }
      const o = marketStats.get(marketKey);
      const weight = getRecencyWeight(slipDate, anchorDate);
      const isWin = result.includes("win");
      if (isWin) {
        o.wins += 1;
        o.weightedWins += weight;
      } else {
        o.losses += 1;
      }
      o.weightedTotal += weight;

      const date = bet.DATE ?? bet.date ?? bet.Date;
      const gameKey = fixtureKey({
        DATE: date, COUNTRY: country, LEAGUE: league,
        HOME_TEAM: bet.HOME_TEAM ?? bet.home_team,
        AWAY_TEAM: bet.AWAY_TEAM ?? bet.away_team,
      });
      if (gameKey) {
        const matchDate = new Date(date);
        if (!o.games.has(gameKey)) {
          o.games.set(gameKey, { date: matchDate, win: false, selections: new Map() });
        }
        const game = o.games.get(gameKey);
        if (isWin) game.win = true;
        const type = String(bet.BET_TYPE ?? bet.bet_type ?? "").trim().toLowerCase();
        const selection = String(bet.BET_SELECTION ?? bet.bet_selection ?? "").trim().toLowerCase().replace(/\s+/g, "");
        if (type && selection) {
          const key = JSON.stringify([type, selection]);
          if (!game.selections.has(key)) game.selections.set(key, new Set());
          game.selections.get(key).add(isWin ? "win" : "loss");
        }
      }
    }
  }

  const isActive = (teamKey) => {
    if (activeWithinDays == null || activeWithinDays <= 0) return true;
    const last = teamLastSlip.get(teamKey);
    if (!last) return false; // no parseable BET_ID date → treat as inactive
    return anchorDate.getTime() - last.getTime() <= activeMs;
  };

  // Actual form uses all available scored fixtures, independently of market filters.
  const { matches } = buildHistoricalMatchHistory(deduplicatedBets || []);
  const formByTeam = new Map();
  for (const match of matches) {
    const date = new Date(match.DATE);
    if (!Number.isFinite(date.getTime())) continue;
    for (const [name, side] of [[match.HOME_TEAM, "H"], [match.AWAY_TEAM, "A"]]) {
      const key = [name, match.COUNTRY, match.LEAGUE].map(v => String(v).trim().toLowerCase()).join("_");
      if (!formByTeam.has(key)) formByTeam.set(key, []);
      formByTeam.get(key).push({ date, outcome: match.outcome === "D" ? "D" : match.outcome === side ? "W" : "L" });
    }
  }
  const marketRows = [];
  for (const o of marketStats.values()) {
    const settled = o.wins + o.losses;


    const winRate = settled > 0 ? (o.wins / settled) * 100 : 0;
    const weightedWinRate =
      o.weightedTotal > 0
        ? (o.weightedWins / o.weightedTotal) * 100
        : winRate;


    let uniqueSelectionWins = 0, uniqueSelectionLosses = 0, conflictingSelections = 0;
    for (const game of o.games.values()) {
      for (const outcomes of game.selections.values()) {
        if (outcomes.size !== 1) { conflictingSelections++; continue; }
        if (outcomes.has("win")) uniqueSelectionWins++;
        else uniqueSelectionLosses++;
      }
    }
    const uniqueSelections = uniqueSelectionWins + uniqueSelectionLosses;
    if (uniqueSelections < minSettled) continue;
    const wilsonWinRate = calculateWilsonScore(uniqueSelectionWins, uniqueSelections) * 100;
    const last10 = [...o.games.values()].filter(g => Number.isFinite(g.date.getTime()))
      .sort((a, b) => b.date - a.date)
      .slice(0, 10);
    const recentOutcomes = last10.flatMap(g => [...g.selections.values()].filter(v => v.size === 1));
    const recentWins = recentOutcomes.filter(v => v.has("win")).length;
    const recentWinRate = recentOutcomes.length ? 100 * recentWins / recentOutcomes.length : 0;
    const form = (formByTeam.get(o.teamKey) || []).slice().sort((a,b) => b.date - a.date).slice(0,10);
    const teamForm = {
      played: form.length,
      wins: form.filter(g => g.outcome === "W").length,
      draws: form.filter(g => g.outcome === "D").length,
      losses: form.filter(g => g.outcome === "L").length,
    };

    const compositeScore =
      wilsonWinRate * 0.5 +
      Math.min(uniqueSelectionWins * 2, 100) * 0.3 +
      recentWinRate * 0.2 +
      Math.min(uniqueSelections * 0.2, 5);

    marketRows.push({
      teamName: o.teamName,
      country: o.country,
      league: o.league,
      teamKey: o.teamKey,
      bestMarket: o.market,
      wins: o.wins,
      losses: o.losses,
      totalBets: settled,
      uniqueFixtures: o.games.size,
      uniqueSelections,
      uniqueSelectionWins,
      uniqueSelectionLosses,
      conflictingSelections,
      uniqueSelectionWinRate: uniqueSelections ? Number((100 * uniqueSelectionWins / uniqueSelections).toFixed(1)) : 0,
      winRate: parseFloat(winRate.toFixed(1)),
      weightedWinRate: parseFloat(weightedWinRate.toFixed(1)),
      wilsonWinRate,
      recentWins,
      recentBets: recentOutcomes.length,
      teamForm,
      recentWinRate: parseFloat(recentWinRate.toFixed(1)),
      compositeScore,
      lastBetDate: teamLastSlip.get(o.teamKey) || null,
    });
  }

  // One row per team+league — keep highest market rating; drop inactive teams
  const byTeam = new Map();
  for (const row of marketRows) {
    if (!isActive(row.teamKey)) continue;
    const prev = byTeam.get(row.teamKey);
    if (!prev || row.compositeScore > prev.compositeScore) {
      byTeam.set(row.teamKey, row);
    }
  }

  const ranked = [...byTeam.values()]
    .sort(
      (a, b) =>
        (b.compositeScore || 0) - (a.compositeScore || 0) ||
        (b.winRate || 0) - (a.winRate || 0),
    )
    .slice(0, limit)
    .map((row) => {
      const individualBets = teamBets.get(row.teamKey) || [];
      // Build bet-type breakdown from all markets for this team (for filters / display)
      const typeMap = new Map();
      for (const bet of individualBets) {
        const market = categorizeMarket(bet.BET_TYPE ?? bet.bet_type);
        if (market === "Other") continue;
        if (!typeMap.has(market)) {
          typeMap.set(market, { wins: 0, losses: 0, totalWithResult: 0 });
        }
        const t = typeMap.get(market);
        const result = String(bet.RESULT ?? bet.result ?? "").toLowerCase();
        if (result.includes("win")) {
          t.wins += 1;
          t.totalWithResult += 1;
        } else if (result.includes("loss")) {
          t.losses += 1;
          t.totalWithResult += 1;
        }
      }
      const betTypeBreakdown = [...typeMap.entries()]
        .map(([betType, stats]) => ({
          betType,
          wins: stats.wins,
          losses: stats.losses,
          total: stats.totalWithResult,
          totalWithResult: stats.totalWithResult,
          winRate:
            stats.totalWithResult > 0
              ? ((stats.wins / stats.totalWithResult) * 100).toFixed(1)
              : "0.0",
          wilsonScore:
            stats.totalWithResult > 0
              ? calculateWilsonScore(stats.wins, stats.totalWithResult) * 100
              : 0,
        }))
        .sort((a, b) => {
          // Put bestMarket first, then by wilson
          if (a.betType === row.bestMarket) return -1;
          if (b.betType === row.bestMarket) return 1;
          return b.wilsonScore - a.wilsonScore;
        });

      return {
        ...row,
        team: row.teamName,
        total: row.totalBets,
        betTypes: Object.fromEntries(
          [...typeMap.entries()].map(([k, v]) => [k, v]),
        ),
        betTypeBreakdown,
        individualBets,
      };
    });

  return ranked;
};
