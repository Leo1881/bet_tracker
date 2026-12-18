import {categoryLabels} from "../utils/teamCategory";
import { buildHistoricalMatchHistory } from "./historicalMatchService";

export const markets = {
  "Straight Win": (game) => game.margin > 0,
  Draw: (game) => game.margin === 0,
  "Double Chance": (game) => game.margin >= 0,
};
for (const line of [0.5, 1.5, 2.5, 3.5, 4.5]) {
  markets["Over " + line] = (game) => game.totalGoals > line;
  markets["Under " + line] = (game) => game.totalGoals < line;
}

export const defaults = {
  market: "Straight Win",
  size: 10,
  minimum: 10,
  rate: 70,
  activity: "3 months",
  venue: "All",
  country: "",
  league: "",
  search: "",
  overview: false,
  ascending: false,
};

export function cutoff(today, activity) {
  if (activity === "All time") return "";
  const date = new Date(today + "T00:00:00Z");
  const n = parseInt(activity, 10);
  if (activity.includes("days")) date.setUTCDate(date.getUTCDate() - n);
  else {
    const day = date.getUTCDate();
    date.setUTCMonth(date.getUTCMonth() - n, 1);
    const end = new Date(
      Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
    );
    date.setUTCDate(Math.min(day, end.getUTCDate()));
  }
  return date.toISOString().slice(0, 10);
}

export function indexForm(bets, today) {
  const { matches } = buildHistoricalMatchHistory((bets || []).map(categoryLabels));
  const teams = new Map();
  matches.sort(
    (a, b) =>
      b.normalizedDate.localeCompare(a.normalizedDate) ||
      a.fixtureKey.localeCompare(b.fixtureKey),
  );
  for (const match of matches) {
    if (match.normalizedDate > today) continue;
    const [, country, league, home, away] = JSON.parse(match.fixtureKey);
    for (const venue of ["Home", "Away"]) {
      const atHome = venue === "Home";
      const key = JSON.stringify([country, atHome ? home : away]);
      const name = atHome ? match.HOME_TEAM : match.AWAY_TEAM;
      if (!teams.has(key)) teams.set(key, { key, name, country, games: [] });
      const margin = (match.HOME_SCORE - match.AWAY_SCORE) * (atHome ? 1 : -1);
      teams.get(key).games.push({ ...match, league, venue, margin });
    }
  }
  return [...teams.values()];
}

export function summarize(games, market) {
  const results = games.map(markets[market]);
  const hits = results.filter(Boolean).length;
  const miss = results.indexOf(false);
  return {
    results,
    hits,
    rate: (100 * hits) / games.length,
    streak: miss < 0 ? hits : miss,
  };
}

export function leaderboard(teams, filters, today) {
  const {
    activity,
    size,
    minimum,
    venue,
    country,
    league,
    market,
    search,
    rate,
    ascending,
  } = filters;
  const since = cutoff(today, activity);
  const query = search.trim().toLowerCase();
  const rows = [];
  for (const team of teams) {
    if (country && team.country !== country) continue;
    if (query && !team.name.toLowerCase().includes(query)) continue;
    const history = team.games.filter(
      (g) =>
        (!league || league === g.league) &&
        (venue === "All" || venue === g.venue),
    );
    if (!history.length || history[0].normalizedDate < since) continue;
    const games = history.slice(0, size);
    const stats = summarize(games, market);
    if (!query && (games.length < minimum || stats.rate < rate)) continue;
    rows.push({
      ...team,
      games,
      ...stats,
      last: games[0].normalizedDate,
      comparison: [5, 10].map((n) =>
        history.length >= n
          ? summarize(history.slice(0, n), market).rate
          : null,
      ),
    });
  }
  return rows.sort(
    (a, b) =>
      (ascending ? 1 : -1) * (a.rate - b.rate) ||
      b.games.length - a.games.length ||
      b.last.localeCompare(a.last) ||
      a.name.localeCompare(b.name),
  );
}
