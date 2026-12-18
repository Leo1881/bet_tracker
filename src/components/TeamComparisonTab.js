import {categoryLabels} from "../utils/teamCategory";
import React, { useMemo, useState } from "react";
import { indexForm, markets, summarize, cutoff } from "../services/teamForm";
import { normalizeFixtureDate } from "../utils/fixtureDate";

const normalize = (value) =>
  String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
const marketNames = Object.keys(markets);

function pairFixtures(fixtures, teams) {
  const lookup = new Map(teams.map((t) => [t.key, t.games]));
  const seen = new Set();
  const pairs = [];
  for (const fixture of fixtures) {
    const row = categoryLabels(fixture);
    const date = normalizeFixtureDate(row.DATE, row.BET_ID);
    const country = normalize(row.COUNTRY);
    const key = JSON.stringify([
      date || row.DATE,
      country,
      normalize(row.LEAGUE),
      normalize(row.HOME_TEAM),
      normalize(row.AWAY_TEAM),
    ]);
    if (seen.has(key)) continue;
    seen.add(key);
    const sides = [row.HOME_TEAM, row.AWAY_TEAM].map((name, i) => ({
      name: name || "Unknown team",
      venue: i ? "Away" : "Home",
      history: lookup.get(JSON.stringify([country, normalize(name)])) || [],
    }));
    pairs.push({
      key,
      date,
      sides,
      location: [row.COUNTRY, row.LEAGUE, row.TEAM_CATEGORY, date || row.DATE]
        .filter(Boolean)
        .join(" · "),
    });
  }
  return pairs;
}

function Rate({ games, market }) {
  if (!games.length) return <span className="text-gray-400">—</span>;
  const { rate, hits } = summarize(games, market);
  const color =
    rate >= 70
      ? "bg-green-900 text-green-100"
      : rate >= 50
        ? "bg-yellow-900 text-yellow-100"
        : rate >= 40
          ? "bg-orange-900 text-orange-100"
          : "bg-red-900 text-red-100";
  return (
    <span className={"inline-block rounded px-2 py-1 tabular-nums " + color}>
      {Math.round(rate)}%{" "}
      <small>
        ({hits}/{games.length})
      </small>
    </span>
  );
}

function History({ side, market }) {
  const { games, name } = side;
  if (!games.length) return <p>{name} · No history</p>;
  const { results, streak } = summarize(games, market);
  return (
    <div className="tracker-card min-w-0">
      <strong>
        {name} · {market}
      </strong>
      <p className="text-gray-300 my-2">
        Oldest → newest · Hit streak {streak}
      </p>
      <div className="flex flex-wrap gap-1">
        {results
          .slice()
          .reverse()
          .map((hit, i) => (
            <span key={i} className={hit ? "text-green-300" : "text-red-300"}>
              {hit ? "✓" : "×"}
            </span>
          ))}
      </div>
      <details className="mt-2">
        <summary className="cursor-pointer text-blue-300">
          View {name} fixtures
        </summary>
        {games.map((g, i) => (
          <p className="mt-2" key={g.fixtureKey}>
            {g.normalizedDate} · {g.HOME_TEAM}{" "}
            <b>
              {g.HOME_SCORE}–{g.AWAY_SCORE}
            </b>{" "}
            {g.AWAY_TEAM} · {results[i] ? "Hit" : "Miss"}
          </p>
        ))}
      </details>
    </div>
  );
}

function Comparison({ pair, market, size, split, since }) {
  const [open, setOpen] = useState(false);
  const sides = pair.sides.map((side) => {
    // Restrict historical comparisons to games before the uploaded fixture.
    const games = [];
    for (const g of side.history) {
      if (pair.date && g.normalizedDate >= pair.date) continue;
      if (split && side.venue !== g.venue) continue;
      games.push(g);
      if (games.length === size) break;
    }
    return { ...side, games };
  });
  return (
    <article className="tracker-card">
      <div className="flex items-center justify-between gap-2 mb-3">
        <span className="text-xs text-gray-300">
          {pair.location}{" "}
          {!pair.date && " · Date unresolved, using latest results"}
        </span>
        <button
          className="tracker-button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? "Collapse" : "Compare all markets"}
        </button>
      </div>
      <div className="grid grid-cols-2 gap-4">
        {sides.map(({ name, venue, games }) => (
          <div key={venue}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <small className="block text-gray-400 uppercase">{venue}</small>
                <strong className="text-lg">{name}</strong>
              </div>
              <Rate games={games} market={market} />
            </div>
            <p className="text-xs text-gray-300 mt-1">
              {games.length
                ? "Last played " + games[0].normalizedDate
                : "No matching history"}
              {games.length > 0 &&
                games.length < size &&
                " · Only " + games.length + " of " + size + " fixtures"}
              {games.length > 0 &&
                games[0].normalizedDate < since &&
                " · Outside activity window"}
            </p>
          </div>
        ))}
      </div>
      {open && (
        <div className="mt-4">
          <div className="grid md:grid-cols-2 gap-3">
            {sides.map((side) => (
              <History key={side.venue} side={side} market={market} />
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-center mt-4">
              <thead>
                <tr>
                  <th className="text-left">Market</th>
                  {sides.map((s) => (
                    <th key={s.venue}>{s.name}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {marketNames.map((m) => (
                  <tr
                    key={m}
                    className={
                      "border-t border-white/10 " +
                      (m === market ? "bg-blue-900/30" : "")
                    }
                  >
                    <th scope="row" className="text-left font-medium py-2">{m}</th>
                    {sides.map((s) => (
                      <td key={s.venue}>
                        <Rate games={s.games} market={m} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </article>
  );
}

export default function TeamComparisonTab({
  bets,
  fixtures,
  loading,
  onAnalysis,
}) {
  const [market, setMarket] = useState("Straight Win");
  const [size, setSize] = useState(10);
  const [split, setSplit] = useState(false);
  const [activity, setActivity] = useState("3 months");
  const [search, setSearch] = useState("");
  const today = new Date().toISOString().slice(0, 10);
  const pairs = useMemo(
    () =>
      fixtures.length ? pairFixtures(fixtures, indexForm(bets, today)) : [],
    [fixtures, bets, today],
  );
  const visible = pairs.filter((p) =>
    p.sides.some((s) => normalize(s.name).includes(normalize(search))),
  );
  const since = cutoff(today, activity);
  return (
    <section className="tracker-panel text-sm">
      <div className="flex justify-between items-center gap-3">
        <h2 className="tracker-heading">Team Comparison</h2>
        <button className="tracker-button" onClick={onAnalysis}>
          Bet Recommendations
        </button>
      </div>
      {loading ? (
        <p role="status">Analysing your betsheet…</p>
      ) : !pairs.length ? (
        <p className="mt-4">
          Run Fetch &amp; Analyze New Bets in Bet Recommendations to load your Sheet3 fixtures here.
        </p>
      ) : (
        <>
          <p className="my-3 text-gray-300">
            {visible.length} of {pairs.length} fixtures from your latest
            analysis · Inactive teams stay visible. Double Chance includes wins
            and draws.
          </p>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-4">
            <label>
              Market
              <select
                className="tracker-control"
                value={market}
                onChange={(e) => setMarket(e.target.value)}
              >
                {marketNames.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
            <label>
              Last fixtures
              <select
                className="tracker-control"
                value={size}
                onChange={(e) => setSize(Number(e.target.value))}
              >
                {[5, 10, 15, 20].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            <label>
              Venue
              <select
                className="tracker-control"
                value={split ? "split" : "all"}
                onChange={(e) => setSplit(e.target.value === "split")}
              >
                <option value="all">All games</option>
                <option value="split">Home vs Away</option>
              </select>
            </label>
            <label>
              Flag inactivity after
              <select
                className="tracker-control"
                value={activity}
                onChange={(e) => setActivity(e.target.value)}
              >
                {[
                  "7 days",
                  "14 days",
                  "1 month",
                  "3 months",
                  "6 months",
                  "All time",
                ].map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </label>
            <label>
              Search team
              <input
                className="tracker-control"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
          </div>
          <div className="space-y-3">
            {visible.map((pair) => (
              <Comparison
                key={pair.key}
                {...{ pair, market, size, split, since }}
              />
            ))}
            {!visible.length && <p>No matching fixtures.</p>}
          </div>
        </>
      )}
    </section>
  );
}
