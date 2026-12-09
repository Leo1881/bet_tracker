import { useMemo, useState } from "react";
import { dashboardFilterOptions } from "../services/dashboardService";
import { prepareTopTeamsReport } from "../services/topTeamsReportService";
import { ScoringTable } from "./ScoringTeamDetails";

const searchText = value => value.normalize("NFD").replace(/\p{Diacritic}/gu, "")
  .toLowerCase().trim().replace(/\s+/g, " ");
const percent = value => value == null ? "—" : `${value.toFixed(1)}%`;
const suggestionLimit = 20;

export default function QuickLookupTab({selections, blacklist}) {
  const [query, setQuery] = useState("");
  const [selectedKey, setSelectedKey] = useState("");
  const directory = useMemo(() => dashboardFilterOptions(selections).team, [selections]);
  const report = useMemo(() => prepareTopTeamsReport(selections, blacklist), [selections, blacklist]);
  const selected = directory.find(([key]) => key === selectedKey);
  const team = selected && report.teams.find(item => item.key === selectedKey);
  const search = searchText(query);
  const suggestions = !selected && search ? directory.filter(([, label]) =>
    search.split(" ").every(word => searchText(label).includes(word))) : [];
  const markets = team?.markets?.map(({key, label, stats}) => ({key, values: [
    label, stats.overall.fixtures, stats.overall.wins, stats.overall.losses, stats.overall.sample,
    percent(stats.overall.winRate),
  ]}));

  function choose(key, label) {
    setSelectedKey(key);
    setQuery(label);
  }

  return <section className="tracker-panel space-y-5" aria-labelledby="quick-lookup-heading">
    <div>
      <h2 className="tracker-heading" id="quick-lookup-heading">Quick Team Lookup</h2>
      <p className="mt-1 text-sm text-gray-300">Search your history and choose a team and competition.</p>
    </div>
    <form className="max-w-xl" onSubmit={event => {
      event.preventDefault();
      if (suggestions.length === 1) choose(...suggestions[0]);
    }}>
      <label className="block text-sm font-medium" htmlFor="quick-lookup-team">Team name</label>
      <input
        id="quick-lookup-team"
        type="search"
        autoComplete="off"
        className="tracker-control"
        value={query}
        placeholder="Enter a team name"
        onChange={event => {
          setQuery(event.target.value);
          setSelectedKey("");
        }}
      />
      {suggestions.length > 0 && <ul aria-label="Matching teams" className="tracker-card mt-2 grid max-h-64 gap-1 overflow-y-auto !p-2">
        {suggestions.slice(0, suggestionLimit).map(([key, label]) => <li key={key}>
          <button type="button" className="tracker-nav-item w-full" onClick={() => choose(key, label)}>{label}</button>
        </li>)}
      </ul>}
      {suggestions.length > suggestionLimit && <p className="mt-2 text-sm text-gray-300">
        Showing {suggestionLimit} of {suggestions.length} matches. Add the league or country to narrow the list.
      </p>}
      {!selected && search && !suggestions.length && <p role="status" className="mt-2 text-sm text-gray-300">
        No matching teams. Try part of the name as it appears in your history.
      </p>}
      {!directory.length && !search && <p className="mt-2 text-sm text-gray-300">No teams are available in the current history.</p>}
    </form>
    {selected && <section className="min-w-0 space-y-4" aria-labelledby="quick-lookup-result">
      <div>
        <h3 className="text-lg font-semibold" id="quick-lookup-result">{selected[1]}</h3>
        {team?.blacklisted && <p className="text-sm text-amber-200">
          Blacklisted{team.blacklistReason && ` · ${team.blacklistReason}`}
        </p>}
      </div>
      <dl className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        {[
          ["Distinct settled fixtures", team?.overall.fixtures ?? 0], ["Settled picks", team?.overall.sample ?? 0],
          ["Correct", team?.overall.wins ?? 0], ["Incorrect", team?.overall.losses ?? 0],
          ["Win rate", percent(team?.overall.winRate)],
        ].map(([label, value]) => <div key={label} className="tracker-card min-w-0 sm:flex-1">
          <dt className="text-sm text-gray-300">{label}</dt>
          <dd className="text-xl font-semibold tabular-nums">{value}</dd>
        </div>)}
      </dl>
      {team?.overall.sample > 0 ? <p className="text-sm text-gray-300">
        Counts use the same selection rules as Top Teams. A fixture can contribute several picks across markets.
      </p> : <p className="text-sm text-gray-300">No settled picks could be attributed to this team in this competition.</p>}
      {!!markets?.length && <ScoringTable title="Record by market"
        headers={["Market", "Fixtures", "Correct", "Incorrect", "Settled", "Win rate"]} rows={markets} />}
    </section>}
  </section>;
}
