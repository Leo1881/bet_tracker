import React, { useMemo, useState } from "react";
import {
  defaults,
  indexForm,
  leaderboard,
  markets,
  summarize,
} from "../services/teamForm";

const pageSize = 25;
const names = Object.keys(markets);
const unique = (values) => [...new Set(values)].sort();
const percent = (rate) => (rate == null ? "—" : Math.round(rate) + "%");

function Rate({ rate }) {
  const color =
    rate >= 70
      ? "bg-green-900 text-green-100"
      : rate >= 50
        ? "bg-yellow-900 text-yellow-100"
        : rate >= 40
          ? "bg-orange-900 text-orange-100"
          : "bg-red-900 text-red-100";
  return (
    <span className={"inline-block rounded px-3 py-1 font-semibold " + color}>
      {percent(rate)}
    </span>
  );
}

function FixtureList({ row, market }) {
  return (
    <div className="tracker-detail p-4 text-left">
      <strong>
        {row.name} · {market} · newest first
      </strong>
      <ul className="mt-2">
        {row.games.map((g, i) => (
          <li className="flex gap-4 py-1" key={g.fixtureKey}>
            <time>{g.normalizedDate}</time>
            <span
              className={row.results[i] ? "text-green-300" : "text-red-300"}
            >
              {row.results[i] ? "✓ Hit" : "× Miss"}
            </span>
            <span>
              {g.HOME_TEAM}{" "}
              <b>
                {g.HOME_SCORE} – {g.AWAY_SCORE}
              </b>{" "}
              {g.AWAY_TEAM}
            </span>
            <span className="text-gray-400">{g.LEAGUE}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function TeamFormTab({ bets }) {
  const [f, setFilters] = useState(defaults);
  const [page, setPage] = useState(0);
  const [expanded, expand] = useState(null);
  const today = new Date().toISOString().slice(0, 10);
  const teams = useMemo(() => indexForm(bets, today), [bets, today]);
  const countries = useMemo(() => unique(teams.map((t) => t.country)), [teams]);
  const leagues = useMemo(
    () =>
      unique(
        teams
          .filter((t) => !f.country || f.country === t.country)
          .flatMap((t) => t.games.map((g) => g.league)),
      ),
    [teams, f.country],
  );
  const rows = useMemo(() => leaderboard(teams, f, today), [teams, f, today]);
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const current = Math.min(page, pages - 1);
  const start = current * pageSize;
  const visible = rows.slice(start, start + pageSize);
  function update(change) {
    setFilters({ ...f, ...change });
    setPage(0);
    expand(null);
  }
  function select(label, key, options) {
    return (
      <label>
        {label}
        <select
          className="tracker-control"
          value={f[key]}
          onChange={(event) => {
            const value =
              typeof f[key] === "number"
                ? Number(event.target.value)
                : event.target.value;
            const change = { [key]: value };
            if (key === "size") change.minimum = value;
            if (key === "country") change.league = "";
            if (key === "market") change.ascending = false;
            update(change);
          }}
        >
          {options.map((v) => (
            <option key={v} value={v}>
              {v === "" ? "All" : key === "rate" ? percent(v) : v}
            </option>
          ))}
        </select>
      </label>
    );
  }
  const columns = f.overview ? names : [f.market];
  return (
    <section className="tracker-panel text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="tracker-heading">Team Form</h2>
        <div className="flex gap-2">
          {["Market", "Overview"].map((label, i) => (
            <button
              key={label}
              aria-pressed={f.overview === Boolean(i)}
              className={
                f.overview === Boolean(i) ? "tracker-primary" : "tracker-button"
              }
              onClick={() => update({ overview: Boolean(i) })}
            >
              {label}
            </button>
          ))}
          <button className="tracker-button" onClick={() => update(defaults)}>
            Reset
          </button>
        </div>
      </div>
      <p className="my-3 text-gray-300">
        Last played checks the latest recorded fixture matching your filters.
        Form can include older games. Double Chance counts wins and draws.
      </p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {select("Market", "market", names)}
        {select("Last played within", "activity", [
          "7 days",
          "14 days",
          "1 month",
          "3 months",
          "6 months",
          "All time",
        ])}
        {select("Last fixtures", "size", [5, 10, 15, 20])}
        {select(
          "Minimum fixtures",
          "minimum",
          [1, 5, 10, 15, 20].filter((n) => n <= f.size),
        )}
        {select(
          "Minimum hit rate",
          "rate",
          Array.from({ length: 11 }, (_, i) => i * 10),
        )}
        {select("Venue", "venue", ["All", "Home", "Away"])}
        {select("Country", "country", ["", ...countries])}
        {select("League", "league", ["", ...leagues])}
        <label className="col-span-2">
          Search team
          <input
            className="tracker-control"
            type="search"
            placeholder="Find any team"
            value={f.search}
            onChange={(e) => update({ search: e.target.value })}
          />
        </label>
      </div>
      <div className="my-4 flex flex-wrap justify-between gap-2 text-gray-300">
        <span aria-live="polite">
          {rows.length
            ? start + 1 + "–" + (start + visible.length) + " of "
            : ""}
          {rows.length} teams · {f.market}
          {f.search.trim() && " · Search ignores both minimums"}
        </span>
        <span>
          {f.overview
            ? "Select a market heading to rank and filter by it"
            : "Oldest → newest · ✓ hit · × miss"}
        </span>
      </div>
      {!rows.length ? (
        <p className="tracker-card">
          No matching teams. Try a lower minimum hit rate or a longer activity
          window.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full whitespace-nowrap text-center tabular-nums">
            <thead className="text-gray-300">
              <tr>
                <th className="p-3 text-left">Team</th>
                <th>Last played</th>
                <th className="px-3">Hits</th>
                {!f.overview && <th>Recent form</th>}
                {columns.map((m) => (
                  <th
                    className="px-3"
                    key={m}
                    aria-sort={
                      m !== f.market
                        ? "none"
                        : f.ascending
                          ? "ascending"
                          : "descending"
                    }
                  >
                    <button
                      onClick={() =>
                        update({
                          market: m,
                          ascending: m === f.market && !f.ascending,
                        })
                      }
                    >
                      {m}
                      {m === f.market ? (f.ascending ? " ↑" : " ↓") : ""}
                    </button>
                  </th>
                ))}
                {!f.overview && (
                  <>
                    <th>Hit streak</th>
                    <th className="px-3">Last 5</th>
                    <th>Last 10</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => (
                <React.Fragment key={row.key}>
                  <tr className="border-t border-white/10">
                    <td className="p-3 text-left">
                      <button
                        className="font-semibold text-blue-300"
                        aria-expanded={expanded === row.key}
                        onClick={() =>
                          expand(expanded === row.key ? null : row.key)
                        }
                      >
                        {expanded === row.key ? "− " : "+ "}
                        {row.name}
                      </button>
                      <div className="text-xs text-gray-400">
                        {row.games[0].COUNTRY} · {row.games[0].LEAGUE}
                      </div>
                    </td>
                    <td>{row.last}</td>
                    <td>
                      {row.hits}/{row.games.length}
                    </td>
                    {!f.overview && (
                      <td className="px-3">
                        <div className="flex justify-center gap-1">
                          {row.games
                            .map((g, i) => (
                              <span
                                key={g.fixtureKey}
                                title={
                                  g.normalizedDate +
                                  " · " +
                                  g.HOME_TEAM +
                                  " " +
                                  g.HOME_SCORE +
                                  "–" +
                                  g.AWAY_SCORE +
                                  " " +
                                  g.AWAY_TEAM
                                }
                                className={
                                  "rounded-full w-5 h-5 " +
                                  (row.results[i]
                                    ? "bg-green-900 text-green-100"
                                    : "bg-red-900 text-red-100")
                                }
                              >
                                {row.results[i] ? "✓" : "×"}
                              </span>
                            ))
                            .reverse()}
                        </div>
                      </td>
                    )}
                    {columns.map((m) => (
                      <td key={m}>
                        <Rate
                          rate={
                            m === f.market
                              ? row.rate
                              : summarize(row.games, m).rate
                          }
                        />
                      </td>
                    ))}
                    {!f.overview && (
                      <>
                        <td>{row.streak}</td>
                        <td>{percent(row.comparison[0])}</td>
                        <td>{percent(row.comparison[1])}</td>
                      </>
                    )}
                  </tr>
                  {expanded === row.key && (
                    <tr>
                      <td colSpan={f.overview ? 3 + names.length : 8}>
                        <FixtureList row={row} market={f.market} />
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 && (
        <div className="mt-4 flex items-center justify-end gap-3">
          <button
            className="tracker-button"
            disabled={!current}
            onClick={() => setPage(current - 1)}
          >
            Previous
          </button>
          {current + 1} / {pages}
          <button
            className="tracker-button"
            disabled={current + 1 >= pages}
            onClick={() => setPage(current + 1)}
          >
            Next
          </button>
        </div>
      )}
    </section>
  );
}
