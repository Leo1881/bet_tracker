import { Fragment, useId, useMemo, useState } from "react";
import {
  filterScoringPopulation, goalLines, prepareScoringReport, scopeScoringReport, scoringDefaults, scoringDefaultSort,
  scoringMetrics, scoringPage, scoringPopulation, scoringVenues, scoringViewDiagnostics,
} from "../services/scoringReportService";
import ScoringTeamDetails, { formatScoring, ScoringPager, ScoringTable, scoringAction, scoringCell } from "./ScoringTeamDetails";

const input = "mt-1 block w-full min-w-0 rounded-md border border-white/25 bg-[#202631] px-2 py-1.5 text-sm text-white";
const columns = [["team", "Team"], ["competition", "Country and league"], ["sample", "Fixtures"], ...scoringMetrics.slice(0, 7)];
const rankMetrics = scoringMetrics.filter(([key]) => ["scored", "total", "over1.5", "over2.5", "over3.5", "btts"].includes(key));
const sortOptions = [...columns, ...scoringMetrics.slice(7), ["rank", "League rank"], ["wilson", "Over Wilson (selected line)"],
  ...scoringMetrics.slice(0, 7).map(([key, label]) => [`recent:${key}`, `Last 10 · ${label}`])];
const rowsLabels = [
  ["raw", "Source rows"], ["missingScores", "Rows with missing scores"], ["invalidScores", "Rows with invalid scores"],
  ["unresolvedDates", "Rows with unresolved dates"], ["missingIdentity", "Rows without a usable fixture identity"],
  ["missingFields", "Rows missing team, country or competition"], ["identicalTeams", "Rows with identical home and away"],
  ["incompleteRows", "Rows marked non-final"],
];
const groupsLabels = [
  ["identified", "Identified fixture groups"], ["duplicates", "Duplicate fixture rows collapsed"],
  ["scored", "Valid scored fixtures"], ["conflicts", "Conflicting score groups"],
  ["missingGroups", "Fixtures with missing scores"], ["invalidGroups", "Fixtures with invalid scores"],
  ["incompleteGroups", "Explicitly non-final fixtures"],
];
const noBlacklist = () => false;

function Select({label, value, options, onChange}) {
  return <label className="min-w-0 text-sm text-gray-200">{label}
    <select className={input} value={value} onChange={event => onChange(event.target.value)}>
      {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
    </select>
  </label>;
}

function DiagnosticCounts({title, data}) {
  return <section>
    <h4 className="font-semibold text-white">{title}</h4>
    {data ? [rowsLabels, groupsLabels].map((labels, index) => <dl key={labels[0][0]}
      aria-label={index === 0 ? "Row diagnostics" : "Fixture diagnostics"} className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
      {labels.map(([key, label]) => <div key={key} className="flex gap-1">
        <dt>{label}</dt><dd className="font-semibold text-white">{data[key]}</dd>
      </div>)}
    </dl>) : <p>Filtered counts are unavailable until the date range is valid.</p>}
  </section>;
}

function Conflicts({records, title}) {
  const [requestedPage, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(records.length / 10));
  const page = Math.min(requestedPage, pages);
  if (!records.length) return null;
  return <div className="grid gap-1">
    <ScoringTable title={title} headers={["Date", "Country", "Competition", "Home", "Away", "Recorded score pairs"]}
      rows={records.slice((page - 1) * 10, page * 10).map(item => ({key: item.key,
        values: [item.date, item.countryLabel, item.leagueLabel, item.homeLabel, item.awayLabel,
          item.scores.map(([home, away]) => `${home}–${away}`).join(", ")],
      }))} />
    {pages > 1 && <ScoringPager label={`${title} pagination`} page={page} pages={pages} onChange={setPage} />}
  </div>;
}

export default function ScoringAnalysisTab({bets, isTeamBlacklisted = noBlacklist}) {
  const [filters, setFilters] = useState(scoringDefaults);
  const [sort, setSort] = useState(scoringDefaultSort);
  const [requestedPage, setPage] = useState(1);
  const [expanded, setExpanded] = useState(() => new Set());
  const [advanced, setAdvanced] = useState(false);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const id = useId();
  const report = useMemo(() => prepareScoringReport(bets), [bets]);
  const {country, league, days, from, to, venue, minimum, rankMetric, goalLine, pageSize, search, bounds} = filters;
  const scope = useMemo(() => scopeScoringReport(report, {country, league, days, from, to}), [report, country, league, days, from, to]);
  const population = useMemo(() => scoringPopulation(scope, venue, minimum, rankMetric), [scope, venue, minimum, rankMetric]);
  const view = useMemo(() => filterScoringPopulation(population, {search, bounds, minimum}), [population, search, bounds, minimum]);
  const {rows, page, pages, offset} = useMemo(
    () => scoringPage(view.qualified, sort, goalLine, requestedPage, pageSize),
    [view.qualified, sort, goalLine, requestedPage, pageSize],
  );
  const diagnostics = useMemo(() => diagnosticsOpen ? scoringViewDiagnostics(scope, {venue, search}) : null,
    [scope, venue, search, diagnosticsOpen]);
  const countryOptions = useMemo(() => [...report.countries].sort((a, b) => a[1].localeCompare(b[1])), [report]);
  const leagueOptions = useMemo(() => [...report.leagues].flatMap(([key, label]) => {
    const [nation] = JSON.parse(key);
    if (country && country !== nation) return [];
    return [[key, country ? label : `${label} (${report.countries.get(nation)})`]];
  }).sort((a, b) => a[1].localeCompare(b[1])), [report, country]);
  const error = scope.error || view.error;
  const rankingName = rankMetrics.find(([key]) => key === rankMetric)[1];

  function change(key, value) {
    setFilters(previous => {
      const next = {...previous, [key]: value};
      if (key === "country" && value && previous.league && JSON.parse(previous.league)[0] !== value) next.league = "";
      return next;
    });
    setPage(1);
  }

  function changeBound(key, edge, value) {
    change("bounds", {...bounds, [key]: {min: "", max: "", ...bounds[key], [edge]: value}});
  }

  function sortBy(key) {
    setSort(previous => ({key, direction: previous.key === key
      ? previous.direction === "asc" ? "desc" : "asc"
      : ["team", "competition", "rank"].includes(key) ? "asc" : "desc"}));
    setPage(1);
  }

  function reset() {
    setFilters(scoringDefaults);
    setSort(scoringDefaultSort);
    setPage(1);
    setExpanded(new Set());
    setAdvanced(false);
    setDiagnosticsOpen(false);
  }

  function toggle(key) {
    setExpanded(previous => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  return <section aria-labelledby={`${id}-heading`} className="min-w-0 rounded-xl border border-white/20 bg-white/5 p-3 text-white sm:p-4">
    <h2 id={`${id}-heading`} className="text-xl font-bold">Scoring Analysis</h2>
    <p className="mt-1 text-sm text-gray-300">Recorded fixture scoring · Reference date {report.referenceDate ?? "unavailable"}</p>
    <div role="group" aria-label="Venue" className="mt-2 inline-flex gap-1 rounded-md border border-white/20 p-1">
      {Object.entries(scoringVenues).map(([key, label]) =>
        <button type="button" key={key} onClick={() => change("venue", key)} aria-pressed={venue === key}
          className={`rounded px-3 py-1 text-sm ${venue === key ? "bg-[#2662a7] text-white" : "text-gray-200 hover:bg-white/10"}`}>{label}</button>)}
    </div>
    <div role="group" aria-label="Scoring filters" className="my-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
      <label className="min-w-0 text-sm text-gray-200">Team search
        <input type="search" className={input} value={search} onChange={event => change("search", event.target.value)} />
      </label>
      <Select label="Country" value={country} options={[["", "All countries"], ...countryOptions]} onChange={value => change("country", value)} />
      <Select label="League" value={league} options={[["", "All leagues"], ...leagueOptions]} onChange={value => change("league", value)} />
      <Select label="Minimum fixtures" value={minimum} options={[3, 5, 10, 15, 20, 30, 50, 100].map(n => [n, n])}
        onChange={value => change("minimum", Number(value))} />
      <Select label="Historical date range" value={days} options={[["", "All history"], ...[30, 60, 90, 180].map(n => [n, `Last ${n} days`]), ["custom", "Custom date range"]]}
        onChange={value => change("days", value)} />
      {days === "custom" && [["from", "Start date"], ["to", "End date"]].map(([key, label]) =>
        <label key={key} className="min-w-0 text-sm text-gray-200">{label}
          <input className={input} type="date" value={filters[key]} aria-invalid={Boolean(scope.error)}
            onChange={event => change(key, event.target.value)} />
        </label>)}
      <Select label="Rows per page" value={pageSize} options={[25, 50, 100].map(n => [n, n])} onChange={value => change("pageSize", Number(value))} />
    </div>
    <details open={advanced} onToggle={event => setAdvanced(event.currentTarget.open)} className="my-2 rounded-md border border-white/20 p-2 text-sm text-gray-200">
      <summary className="cursor-pointer font-semibold text-white">Advanced scoring filters and sorting</summary>
      <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {scoringMetrics.map(([key, label, kind]) => <fieldset key={key} className="min-w-0">
          <legend className="text-sm">{label}{kind === "rate" && " (%)"}</legend>
          <div className="grid grid-cols-2 gap-1">
            {[["min", "Minimum"], ["max", "Maximum"]].map(([edge, name]) => <input key={edge} type="number"
              min="0" max={kind === "rate" ? 100 : undefined} step="any" className={input} placeholder={name}
              aria-label={`${name} ${label}`} value={bounds[key]?.[edge] ?? ""}
              onChange={event => changeBound(key, edge, event.target.value)} />)}
          </div>
        </fieldset>)}
        <Select label="Sort by" value={sort.key} options={sortOptions} onChange={sortBy} />
        <Select label="Sort direction" value={sort.direction} options={[["asc", "Ascending"], ["desc", "Descending"]]}
          onChange={direction => {setSort(previous => ({...previous, direction})); setPage(1);}} />
        <Select label="Wilson goal line" value={goalLine} options={goalLines.map(n => [n, `Over ${n}`])} onChange={value => change("goalLine", value)} />
        <Select label="League ranking metric" value={rankMetric} options={rankMetrics} onChange={value => change("rankMetric", value)} />
      </div>
    </details>
    <div className="my-2 flex flex-wrap items-center gap-2">
      <button type="button" className={scoringAction} onClick={reset}>Reset filters</button>
      <p role="status" className="text-sm text-gray-300">
        {report.available} teams available · {error ? "Qualification unavailable" :
          `${view.matching} matching · ${view.qualified.length} qualifying · ${view.insufficient} below minimum · ${rows.length} displayed`}
      </p>
    </div>
    <details open={diagnosticsOpen} onToggle={event => setDiagnosticsOpen(event.currentTarget.open)}
      className="my-2 rounded-md border border-white/20 p-2 text-sm text-gray-300">
      <summary className="cursor-pointer font-semibold text-white">Historical score integrity diagnostics</summary>
      {diagnosticsOpen && <div className="mt-2 grid gap-2">
        <DiagnosticCounts title="Full dataset" data={report.diagnostics} />
        <DiagnosticCounts title="Filtered venue, geography, dates and team search before qualification" data={diagnostics} />
        <p>Row issue counts can overlap. Identified groups use a usable fixture identity and distinct participants. Conflicting score pairs take precedence in the group counts.</p>
        <Conflicts title="Conflicting fixtures in full dataset" records={report.diagnostics.conflictRecords} />
        {diagnostics && <Conflicts title="Conflicting fixtures in filtered view" records={diagnostics.conflictRecords} />}
      </div>}
    </details>
    <p className="my-2 text-xs text-gray-300">
      These scoring frequencies describe the fixtures recorded in a selective dataset. A valid recorded score is treated as final unless fixture status explicitly marks it non-final. Wilson bounds are descriptive.
    </p>
    {error && <p role="alert" className="mb-2 text-sm text-amber-200">{error}</p>}
    {!rows.length || error ? <p className="rounded-md border border-white/20 p-3 text-sm text-gray-300">
      {error ? "Correct the filters to view the report." : !report.sources.length ? "No historical data is loaded."
        : !report.fixtures.length ? "No verified scored fixtures are available."
        : !view.matching ? "No teams match the search, geography and date filters."
        : "No matching teams meet the venue sample and scoring filters."}
    </p> : <>
      <div className="w-full min-w-0 overflow-x-auto rounded-md border border-white/20" tabIndex={0} role="region" aria-label="Scrollable scoring table">
        <table aria-label="Team scoring report" className="w-full text-sm text-gray-200">
          <thead className="bg-white/10"><tr>
            {columns.map(([key, label]) => <th key={key} scope="col" className={scoringCell}
              aria-sort={sort.key === key ? sort.direction === "asc" ? "ascending" : "descending" : undefined}>
              <button type="button" onClick={() => sortBy(key)}>{label}{sort.key === key && <span aria-hidden="true">{sort.direction === "asc" ? " ↑" : " ↓"}</span>}</button>
            </th>)}
            <th scope="col" className={scoringCell}>Details</th>
          </tr></thead>
          <tbody className="divide-y divide-white/10">
            {rows.map(entry => {
              const {team, stats} = entry;
              const open = expanded.has(team.key);
              const detailsId = `${id}-${encodeURIComponent(team.key)}`;
              return <Fragment key={team.key}>
                <tr>
                  <th scope="row" className={`${scoringCell} font-semibold`}>{team.label}
                    {isTeamBlacklisted(team.label) && <span className="ml-1 text-xs font-normal text-amber-200">Blacklisted</span>}
                  </th>
                  <td className={scoringCell}>{team.countryLabel} · {team.leagueLabel}</td>
                  <td className={scoringCell}>{stats.sample}</td>
                  {scoringMetrics.slice(0, 7).map(([key, , kind]) =>
                    <td className={`${scoringCell} tabular-nums`} key={key}>{formatScoring(stats.metrics[key], kind)}</td>)}
                  <td className={scoringCell}><button type="button" className={scoringAction} aria-expanded={open}
                    aria-controls={open ? detailsId : undefined} onClick={() => toggle(team.key)}
                    aria-label={`${open ? "Hide" : "Show"} scoring details for ${team.label}, ${team.leagueLabel}, ${team.countryLabel}`}>
                    {open ? "Hide" : "Details"}
                  </button></td>
                </tr>
                {open && <tr id={detailsId}><td colSpan={columns.length + 1}>
                  <ScoringTeamDetails entry={entry} venue={venue} benchmark={scope.benchmarks.get(team.competition)}
                    allHistory={report.allTeams.get(team.key)} rankingName={rankingName} />
                </td></tr>}
              </Fragment>;
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-gray-300">
        <ScoringPager label="Team report pagination" page={page} pages={pages} onChange={setPage} />
        <span>Rows {offset + 1}–{offset + rows.length}</span>
      </div>
    </>}
  </section>;
}
