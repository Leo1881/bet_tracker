import { Fragment, useId, useMemo, useState } from "react";
import { outcomeLabels } from "../services/dashboardService";
import {
  filterPerformanceReport, performanceDefaults, performanceDefaultSort, performanceDetails,
  performancePage, performanceSampleLabel, preparePerformanceReport,
} from "../services/performanceReportService";

const percent = value => value === null ? "—" : `${value.toFixed(1)}%`;
const action = "rounded-md border border-white/25 px-2.5 py-1.5 text-sm font-semibold text-blue-100 hover:bg-white/10 disabled:opacity-40";
const input = "mt-1 block w-full min-w-0 rounded-md border border-white/25 bg-[#202631] px-2 py-1.5 text-sm text-white";
const cell = "whitespace-nowrap px-2 py-1.5 text-left";
const metrics = [
  ["fixtures", "Fixtures"], ["total", "Total selections"], ["settled", "Settled"],
  ["wins", "Wins"], ["losses", "Losses"], ["pending", "Pending"], ["rate", "Success rate"], ["wilson", "Wilson lower bound"],
];
const breakdownMetrics = metrics.filter(([key]) => key !== "total" && key !== "pending");
const diagnosticLabels = [
  ["selections", "Canonical selections"], ["conflicts", "Conflicts"], ["unresolvedDates", "Unresolved dates"],
  ["missingFixtureIdentities", "Missing fixture identities"], ["missingGeography", "Missing country or league"],
  ["unsupportedMarkets", "Ambiguous or unsupported markets"], ["nonBinary", "Non-binary outcomes"],
];

function metricText(group, key) {
  return key === "rate" || key === "wilson" ? percent(group[key]) : group[key];
}

function Filter({label, value, onChange, children}) {
  return <label className="min-w-0 text-sm text-gray-200">{label}
    <select className={input} value={value} onChange={event => onChange(event.target.value)}>{children}</select>
  </label>;
}

function DiagnosticCounts({title, counts}) {
  return <div>
    <h4 className="font-semibold text-white">{title}</h4>
    {counts ? <dl className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
      {[...(counts.raw === undefined ? [] : [["raw", "Source rows"], ["duplicatesRemoved", "Duplicates removed"]]),
        ...diagnosticLabels,
        ...(counts.excludedDates === undefined ? [] : [["excludedDates", "Unresolved dates excluded by period"]]),
      ].map(([key, label]) => <div key={key} className="flex gap-1">
        <dt>{label}</dt><dd className="font-semibold text-white">{counts[key]}</dd>
      </div>)}
    </dl> : <p>Filtered counts are unavailable until a valid date range is selected.</p>}
  </div>;
}

function Breakdown({title, rows, minimum, firstColumn}) {
  return <table aria-label={title} className="w-full text-sm">
    <caption className="p-1 text-left font-semibold text-white">{title}</caption>
    <thead className="bg-white/10 text-gray-200">
      <tr>
        <th scope="col" className={cell}>{firstColumn}</th>
        {breakdownMetrics.map(([key, label]) => <th key={key} scope="col" className={cell}>{label}</th>)}
        <th scope="col" className={cell}>Sample size</th>
      </tr>
    </thead>
    <tbody className="divide-y divide-white/10">
      {rows.map(row => <tr key={row.key}>
        <th className={`${cell} font-medium`} scope="row">{row.label}</th>
        {breakdownMetrics.map(([key]) => <td className={cell} key={key}>{metricText(row, key)}</td>)}
        <td className={cell}>
          {performanceSampleLabel(row.settled)}
          {row.settled < minimum && row.settled >= 5 && " · Insufficient for main table"}
        </td>
      </tr>)}
    </tbody>
  </table>;
}

function ExpandedDetails({group, countryView, minimum, leagueLabels}) {
  const details = useMemo(() => performanceDetails(group.selections, countryView ? leagueLabels : null),
    [group.selections, countryView, leagueLabels]);
  return <div className="grid gap-2 border-t border-white/15 bg-[#191e27] p-2 text-sm text-gray-200">
    <p>{performanceSampleLabel(group.settled)} · {group.total} recorded selections</p>
    <dl aria-label="Selection outcomes" className="flex flex-wrap gap-x-3 gap-y-1">
      {Object.entries(outcomeLabels).map(([key, label]) => <div key={key} className="flex gap-1">
        <dt>{label}</dt><dd className="font-semibold">{group.outcomes[key]}</dd>
      </div>)}
    </dl>
    <div className="flex flex-wrap gap-x-4 gap-y-1">
      {details.recent.map(item => <p key={item.limit}>
        Last {item.limit} settled selections · {percent(item.rate)} · {item.wins} W / {item.losses} L · n={item.settled}
      </p>)}
    </div>
    {(details.unresolvedDates > 0 || details.ambiguousDays > 0) && <p className="text-gray-300">
      {details.unresolvedDates > 0 && <>{details.unresolvedDates} win/loss records with unresolved dates are excluded from recent periods. </>}
      {details.ambiguousDays > 0 && <>Selections on {details.ambiguousDays} fixture dates use a deterministic tie-break because same-day order is unverified.</>}
    </p>}
    <Breakdown title="Market families (aggregates)" rows={details.families} minimum={minimum} firstColumn="Market family" />
    <Breakdown title="Exact market breakdown" rows={details.exact} minimum={minimum} firstColumn="Market selection" />
    {details.leagues && <Breakdown title="Competitions in this country" rows={details.leagues} minimum={minimum} firstColumn="Competition" />}
  </div>;
}

export default function PerformanceTab({history}) {
  const [filters, setFilters] = useState(performanceDefaults);
  const [sort, setSort] = useState(performanceDefaultSort);
  const [requestedPage, setPage] = useState(1);
  const [expanded, setExpanded] = useState(() => new Set());
  const id = useId();
  const report = useMemo(() => preparePerformanceReport(history), [history]);
  const result = useMemo(() => filterPerformanceReport(report, filters), [report, filters]);
  const {rows, page, pages, offset} = useMemo(
    () => performancePage(result.groups, sort, requestedPage, filters.pageSize),
    [result.groups, sort, requestedPage, filters.pageSize],
  );
  const countryView = filters.view === "countries";
  const columns = [...(countryView ? [["country", "Country"]] : [["league", "League"], ["country", "Country"]]), ...metrics];

  function change(field, value) {
    setFilters(previous => ({...previous, [field]: value}));
    if (field === "view" && value === "countries" && sort.key === "league") setSort(performanceDefaultSort);
    setPage(1);
  }

  function sortBy(key) {
    setSort(previous => ({key, direction: previous.key === key
      ? previous.direction === "asc" ? "desc" : "asc"
      : key === "country" || key === "league" ? "asc" : "desc"}));
    setPage(1);
  }

  function toggle(key) {
    setExpanded(previous => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function reset() {
    setFilters(performanceDefaults);
    setSort(performanceDefaultSort);
    setPage(1);
    setExpanded(new Set());
  }

  return <section aria-labelledby={`${id}-heading`} className="min-w-0 rounded-xl border border-white/20 bg-white/5 p-3 text-white sm:p-4">
    <h2 id={`${id}-heading`} className="text-xl font-bold">Performance</h2>
    <p className="mt-1 text-sm text-gray-300">Historical selection performance · Reference date {report.referenceDate ?? "unavailable"}</p>
    <div className="mt-3 inline-flex gap-1 rounded-md border border-white/20 p-1" role="group" aria-label="Performance view">
      {[["leagues", "Leagues"], ["countries", "Countries"]].map(([value, label]) =>
        <button type="button" key={value} aria-pressed={filters.view === value} onClick={() => change("view", value)}
          className={`rounded px-3 py-1 text-sm ${filters.view === value ? "bg-[#2662a7] text-white" : "text-gray-200 hover:bg-white/10"}`}>{label}</button>)}
    </div>
    <div className="my-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4" role="group" aria-label="Performance filters">
      <label className="min-w-0 text-sm text-gray-200">Search country or league
        <input className={input} type="search" value={filters.search} onChange={event => change("search", event.target.value)} />
      </label>
      {!countryView && <Filter label="Country filter" value={filters.country} onChange={value => change("country", value)}>
        <option value="">All countries</option>
        {report.countryOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </Filter>}
      <Filter label="Market" value={filters.market} onChange={value => change("market", value)}>
        <option value="">All markets</option>
        {report.marketGroups.map(({label, options}) => <optgroup key={label} label={label}>
          {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
        </optgroup>)}
      </Filter>
      <Filter label="Minimum settled selections" value={filters.minimum} onChange={value => change("minimum", Number(value))}>
        {[5, 10, 20, 30, 50, 100, 200].map(n => <option key={n} value={n}>{n}</option>)}
      </Filter>
      <Filter label="Historical date range" value={filters.days} onChange={value => change("days", value)}>
        <option value="">All history</option>
        {[30, 60, 90, 180].map(n => <option key={n} value={n}>Last {n} days</option>)}
        <option value="custom">Custom date range</option>
      </Filter>
      {filters.days === "custom" && [["from", "Start date"], ["to", "End date"]].map(([key, label]) =>
        <label key={key} className="min-w-0 text-sm text-gray-200">{label}
          <input className={input} type="date" value={filters[key]} aria-invalid={Boolean(result.error)}
            onChange={event => change(key, event.target.value)} />
        </label>)}
      <Filter label="Rows per page" value={filters.pageSize} onChange={value => change("pageSize", Number(value))}>
        {[25, 50, 100].map(n => <option key={n} value={n}>{n}</option>)}
      </Filter>
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={reset} className={action}>Reset filters</button>
      <p role="status" className="text-sm text-gray-300">
        {result.available} available · {result.error ? "Matching and qualification unavailable" :
          `${result.matching} matching · ${result.groups.length} qualifying · ${result.excluded} below minimum · ${rows.length} displayed`}
      </p>
    </div>
    <details className="my-3 rounded-md border border-white/20 p-2 text-sm text-gray-300">
      <summary className="cursor-pointer font-semibold text-white">Historical data diagnostics</summary>
      <div className="mt-2 grid gap-2">
        <DiagnosticCounts title="Full dataset" counts={report.diagnostics} />
        <DiagnosticCounts title="Filtered records before minimum sample and pagination" counts={result.diagnostics} />
        <p>Duplicate counts apply to the full dataset. Records without a verified fixture identity are excluded from fixture counts.</p>
        {result.diagnostics && result.ungrouped > 0 && <p>{result.ungrouped} filtered records lack geography needed for this view.</p>}
        <p>Win rate uses recorded wins and losses. Wilson is the descriptive 95% lower bound. Selections from the same fixture can be correlated.</p>
        <p>Market family and exact breakdowns are separate summaries of the same records. Fixture counts can overlap across markets.</p>
      </div>
    </details>
    {result.error && <p role="alert" className="mb-2 text-sm text-amber-200">{result.error}</p>}
    {!rows.length ? <p className="rounded-md border border-white/20 p-3 text-sm text-gray-300">
      {result.error ? "Correct the date range to view results."
        : !report.rows.length ? "No historical data is loaded."
        : !result.matching ? "No groups match the selected filters."
        : `No matching groups have at least ${filters.minimum} settled selections.`}
    </p> : <>
      <div role="region" aria-label="Scrollable historical performance table" tabIndex={0} className="w-full min-w-0 overflow-x-auto rounded-md border border-white/20">
        <table aria-label={countryView ? "Country performance" : "League performance"} className="w-full text-sm text-gray-200">
          <thead className="bg-white/10 text-white">
            <tr>
              {columns.map(([key, label]) => <th key={key} scope="col" className={cell}
                aria-sort={sort.key === key ? sort.direction === "asc" ? "ascending" : "descending" : undefined}>
                <button type="button" onClick={() => sortBy(key)}>{label}{sort.key === key && <span aria-hidden="true">
                  {sort.direction === "asc" ? " ↑" : " ↓"}
                </span>}</button>
              </th>)}
              <th scope="col" className={cell}>Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/10">
            {rows.map(group => {
              const key = `${filters.view}:${group.key}`;
              const open = expanded.has(key);
              const detailsId = `${id}-${encodeURIComponent(key)}`;
              const name = countryView ? group.countryLabel : `${group.leagueLabel}, ${group.countryLabel}`;
              return <Fragment key={key}>
                <tr>
                  {columns.map(([field], index) => {
                    const value = field === "league" ? group.leagueLabel : field === "country" ? group.countryLabel : metricText(group, field);
                    return index === 0 ? <th key={field} scope="row" className={`${cell} font-semibold`}>{value}</th>
                      : <td key={field} className={`${cell} tabular-nums`}>{value}</td>;
                  })}
                  <td className={cell}><button type="button" aria-expanded={open} aria-controls={open ? detailsId : undefined}
                    aria-label={`${open ? "Hide" : "Show"} details for ${name}`} className={action} onClick={() => toggle(key)}>
                    {open ? "Hide" : "Details"}
                  </button></td>
                </tr>
                {open && <tr id={detailsId}><td colSpan={columns.length + 1}>
                  <ExpandedDetails group={group} countryView={countryView} minimum={filters.minimum} leagueLabels={report.leagues} />
                </td></tr>}
              </Fragment>;
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-gray-300" aria-label="Performance pagination">
        <button type="button" className={action} disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
        <span>Page {page} of {pages} · Rows {offset + 1}–{offset + rows.length}</span>
        <button type="button" className={action} disabled={page === pages} onClick={() => setPage(page + 1)}>Next</button>
      </div>
    </>}
  </section>;
}
