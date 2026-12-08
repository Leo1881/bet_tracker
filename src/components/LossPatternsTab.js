import { Fragment, useId, useMemo, useRef, useState } from "react";
import { fetchSheetData } from "../utils/fetchSheetData";
import { validAvoidRefresh } from "../services/avoidReportService";
import { performanceSampleLabel } from "../services/performanceReportService";
import {
  groupLossReport, lossDefaults, lossDefaultSort, lossStats, lossViews, pageLossGroups, prepareLossReport, scopeLossReport,
} from "../services/lossPatternsReportService";
import LossPatternsDetails, { lossInterval, lossPercent, RecentLossEvidence } from "./LossPatternsDetails";
import { ScoringPager, ScoringTable, scoringAction, scoringCell } from "./ScoringTeamDetails";

const control = "mt-1 block w-full min-w-0 rounded-md border border-white/25 bg-[#202631] px-2 py-1.5 text-sm text-white";
const diagnosticLabels = [
  ["raw", "Source rows"], ["canonical", "Canonical selections"], ["duplicates", "Duplicates removed"],
  ["conflicts", "Conflicts"], ["pending", "Pending"], ["void", "Void"], ["push", "Push"], ["unknown", "Unknown"],
  ["unresolvedDates", "Unresolved dates"], ["unverifiedFixtures", "Unverified fixture identities"],
  ["unattributed", "Unattributed selections"], ["missingOdds", "Settled selections missing odds"],
  ["invalidOdds", "Selections with invalid odds"], ["ambiguousOdds", "Selections with ambiguous odds"],
  ["missingScores", "Missing scores"], ["invalidScores", "Invalid scores"], ["conflictingScores", "Conflicting scores"],
  ["incompleteScores", "Explicitly incomplete scores"], ["inconsistentLosses", "Losses contradicted by verified scores"],
  ["missingReasons", "Losses without reasons"], ["multipleReasons", "Losses with multiple annotations"],
];
const metricColumns = [
  ["sample", "Settled"], ["wins", "Wins"], ["losses", "Losses"], ["displayRate", "Loss rate"],
  ["interval", "95% Wilson interval"], ["lossShare", "Share of losses"], ["fixtures", "Verified fixtures"], ["losingFixtures", "Losing fixtures"], ["band", "Sample size"],
];

function Select({label, value, options, onChange, children}) {
  return <label className="min-w-0 text-sm text-gray-200">{label}
    <select value={value} onChange={event => onChange(event.target.value)} className={control}>
      {options?.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      {children}
    </select>
  </label>;
}

function DiagnosticCounts({label, counts}) {
  return <div>
    <h4 className="font-semibold text-white">{label}</h4>
    {counts ? <dl className="flex flex-wrap gap-x-3 gap-y-1">
      {diagnosticLabels.filter(([key]) => counts[key] !== undefined).map(([key, name]) => <div className="flex gap-1" key={key}>
        <dt>{name}</dt><dd className="font-semibold">{counts[key]}</dd>
      </div>)}
    </dl> : <p>Filtered diagnostics are unavailable until the date range is valid.</p>}
  </div>;
}

function GroupMetric({group, field}) {
  if (field === "displayRate") return <>
    {lossPercent(group.displayRate)}
    {group.displayRate !== null && <div className="mt-1 h-1.5 w-20 overflow-hidden rounded bg-white/15" aria-hidden="true">
      <div className="h-full bg-rose-400" style={{width: `${group.displayRate}%`}} />
    </div>}
  </>;
  if (field === "lossShare") return lossPercent(group.lossShare);
  if (field === "interval") return lossInterval(group.interval);
  if (field === "band") return performanceSampleLabel(group.sample);
  return group[field] ?? "—";
}

export default function LossPatternsTab({history, bets, onBetsRefresh}) {
  const [filters, setFilters] = useState(lossDefaults);
  const [sort, setSort] = useState(lossDefaultSort);
  const [requested, setPage] = useState(1);
  const [expanded, setExpanded] = useState(() => new Set());
  const [refresh, setRefresh] = useState({loading: false, error: "", date: null});
  const refreshing = useRef(false);
  const id = useId();
  const {country, league, market, venue, search, days, from, to, view, marketType, geography, scoreView, minimum, pageSize} = filters;
  const report = useMemo(() => prepareLossReport(history, bets), [history, bets]);
  const scope = useMemo(() => scopeLossReport(report, {country, league, market, venue, search, days, from, to}),
    [report, country, league, market, venue, search, days, from, to]);
  const summary = useMemo(() => lossStats(scope.records), [scope.records]);
  const grouped = useMemo(() => groupLossReport(scope.records, {view, marketType, geography, scoreView, minimum}, summary),
    [scope.records, view, marketType, geography, scoreView, minimum, summary]);
  const {rows, pages, page} = useMemo(() => pageLossGroups(grouped.rows, sort, requested, pageSize),
    [grouped.rows, sort, requested, pageSize]);
  const competitions = report.competitions.filter(item => !country || item.country === country);
  const columns = [
    ["label", view === "teams" ? "Team" : "Group"],
    ...(view === "teams" || view === "odds" || (view === "geography" && geography === "competition")
      ? [["competition", view === "odds" ? "Price source and band" : "Competition / country"]] : []),
    ...(grouped.lossOnly ? metricColumns.filter(([key]) => ["losses", "lossShare", "losingFixtures"].includes(key)) : metricColumns),
  ];
  const viewKey = `${view}:${marketType}:${geography}:${scoreView}`;

  function change(key, value) {
    setFilters(previous => ({
      ...previous, [key]: value,
      ...(key === "country" && previous.league && value && JSON.parse(previous.league)[0] !== value ? {league: ""} : {}),
    }));
    if (key === "view" || key === "scoreView") {
      const nextView = key === "view" ? value : view;
      setSort(nextView === "months" ? {key: "label", direction: "desc"} :
        nextView === "reasons" || (nextView === "scores" && (key === "scoreView" ? value : scoreView) === "mechanisms")
          ? {key: "losses", direction: "desc"} : lossDefaultSort);
    }
    setPage(1);
  }

  function sortBy(key) {
    if (key === "interval" || key === "band") return;
    setSort(previous => ({key: key === "displayRate" ? "rate" : key,
      direction: previous.key === (key === "displayRate" ? "rate" : key)
        ? previous.direction === "asc" ? "desc" : "asc" : ["label", "competition"].includes(key) ? "asc" : "desc"}));
    setPage(1);
  }

  function reset() {
    setFilters(lossDefaults);
    setSort(lossDefaultSort);
    setPage(1);
    setExpanded(new Set());
  }

  function toggle(key) {
    setExpanded(previous => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function refreshSheet() {
    if (refreshing.current) return;
    refreshing.current = true;
    setRefresh(previous => ({...previous, loading: true, error: ""}));
    try {
      const next = await fetchSheetData("Sheet1", {fallbackToDatabase: false});
      if (!validAvoidRefresh(next)) throw new Error("Sheet1 returned an empty or invalid historical snapshot.");
      onBetsRefresh(next);
      setRefresh({loading: false, error: "", date: new Date()});
    } catch (error) {
      setRefresh(previous => ({...previous, loading: false, error: error?.message || "Sheet1 refresh failed."}));
    } finally {
      refreshing.current = false;
    }
  }

  return <section aria-labelledby={`${id}-heading`} className="min-w-0 rounded-xl border border-white/20 bg-white/5 p-3 text-white sm:p-4">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div>
        <h2 id={`${id}-heading`} className="text-xl font-bold">Loss Patterns</h2>
        <p className="text-sm text-gray-300">Recorded selection outcomes · Reference date {report.referenceDate ?? "unavailable"}</p>
      </div>
      <button type="button" className={scoringAction} disabled={refresh.loading} onClick={refreshSheet}>
        {refresh.loading ? "Refreshing Sheet1…" : "Refresh from Sheet1"}
      </button>
    </div>
    <p className="text-sm text-gray-300" role="status">{refresh.date ? `Last refreshed ${refresh.date.toLocaleString()}` : "No successful refresh in this tab"}</p>
    {refresh.error && <p role="alert" className="my-2 rounded border border-amber-400/50 p-2 text-sm text-amber-200">
      {refresh.error}{bets.length > 0 && " Showing the previous historical snapshot."}
    </p>}
    {!scope.error && <dl className="my-2 flex flex-wrap gap-x-5 gap-y-1 rounded-md border border-white/20 p-2 text-sm text-gray-200">
      {[["Settled selections", summary.sample], ["Losing selections", summary.losses],
        ["Overall loss rate", lossPercent(summary.rate)], ["Unique losing fixtures", summary.losingFixtures]].map(([label, value]) =>
        <div key={label} className="flex gap-1"><dt>{label}</dt><dd className="font-semibold text-white">{value}</dd></div>)}
    </dl>}
    <div className="my-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4" role="group" aria-label="Loss Patterns filters">
      <Select label="Report view" value={view} options={Object.entries(lossViews)} onChange={value => change("view", value)} />
      {view === "markets" && <Select label="Market grouping" value={marketType} options={[["exact", "Exact markets"], ["family", "Market families"]]}
        onChange={value => change("marketType", value)} />}
      {view === "geography" && <Select label="Geographic grouping" value={geography} options={[["competition", "Competitions"], ["country", "Countries"]]}
        onChange={value => change("geography", value)} />}
      {view === "scores" && <Select label="Score report" value={scoreView} options={[["mechanisms", "Loss mechanisms"], ["scorelines", "Verified scorelines"]]}
        onChange={value => change("scoreView", value)} />}
      <label className="min-w-0 text-sm text-gray-200">Team search
        <input type="search" className={control} value={search} onChange={event => change("search", event.target.value)} />
      </label>
      <Select label="Country" value={country} options={[["", "All countries"], ...report.countries]} onChange={value => change("country", value)} />
      <Select label="Competition" value={league} options={[["", "All competitions"], ...competitions.map(item => [item.key, item.label])]}
        onChange={value => change("league", value)} />
      <Select label="Market scope" value={market} onChange={value => change("market", value)}>
        <option value="">All markets</option>
        {report.marketOptions.map(([label, options]) => <optgroup key={label} label={label}>
          {options.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </optgroup>)}
      </Select>
      <Select label="Venue" value={venue} options={[["overall", "Overall"], ["home", "Home"], ["away", "Away"]]}
        onChange={value => change("venue", value)} />
      <Select label="Historical date range" value={days}
        options={[["", "All time"], ...[30, 60, 90, 180].map(n => [n, `Last ${n} days`]), ["custom", "Custom date range"]]}
        onChange={value => change("days", value)} />
      {days === "custom" && [["from", "Start date"], ["to", "End date"]].map(([key, label]) =>
        <label key={key} className="min-w-0 text-sm text-gray-200">{label}
          <input type="date" className={control} value={filters[key]} aria-invalid={Boolean(scope.error)}
            onChange={event => change(key, event.target.value)} />
        </label>)}
      {!grouped.lossOnly && <Select label="Minimum settled selections" value={minimum} options={[3, 5, 10, 15, 20, 30, 50, 100].map(n => [n, n])}
        onChange={value => change("minimum", Number(value))} />}
      <Select label="Rows per page" value={pageSize} options={[25, 50, 100].map(n => [n, n])} onChange={value => change("pageSize", Number(value))} />
    </div>
    <div className="my-2 flex flex-wrap items-center gap-2">
      <button type="button" className={scoringAction} onClick={reset}>Reset filters</button>
      <p className="text-sm text-gray-300" role="status">
        {scope.error ? "Result counts unavailable" : `${grouped.matching} matching · ${grouped.rows.length} ${grouped.lossOnly ? "loss groups" : "qualifying"} · ${rows.length} displayed`}
      </p>
    </div>
    <p className="my-2 text-sm text-gray-300">
      {grouped.lossOnly ? "This view groups recorded losses. Loss rates and Wilson intervals require a settled denominator. Loss share uses all losses in the filtered scope."
        : "Loss rate uses settled selections. Loss share uses all losses in the filtered scope. A fixture can contain several selections."}
      {view === "teams" && " Two-participant selections can appear for both teams. Team group totals are not additive."}
      {view === "scores" && " Fixture scores are verified against original rows and exclude incomplete or conflicting fixtures."}
    </p>
    {view === "odds" && <div className="mb-2">
      <p className="text-sm text-gray-300">ODDS1 and ODDS2 are home and away straight-win odds. Double Chance and goals prices require an explicitly recorded selection price.</p>
      {!scope.error && <p className="text-sm text-gray-300">Usable odds · {summary.priced} of {summary.sample} scoped settled selections</p>}
      {grouped.coverage.length > 0 && <details className="my-2 rounded border border-white/20 p-2">
        <summary className="cursor-pointer text-sm font-semibold">Odds coverage by exact market</summary>
        <ScoringTable title="Odds coverage by exact market" headers={["Market", "Settled", "Usable prices", "Coverage"]}
          rows={grouped.coverage.map(item => ({key: item.key, values: [
            item.label, item.sample, item.covered, lossPercent(100 * item.covered / item.sample),
          ]}))} />
      </details>}
    </div>}
    {summary.losses > 0 && <p className="my-2 text-sm text-gray-300">
      Verified scores are available for {summary.verifiedScores} of {summary.losses} losing selections.
      {scope.diagnostics.inconsistentLosses > 0 && ` The score contradicts ${scope.diagnostics.inconsistentLosses} of the recorded losses.`}
    </p>}
    <details className="my-2 rounded-md border border-white/20 p-2 text-sm text-gray-300">
      <summary className="cursor-pointer font-semibold text-white">Historical data quality</summary>
      <div className="mt-2 grid gap-2">
        <DiagnosticCounts label="Full dataset" counts={report.diagnostics} />
        <DiagnosticCounts label="Filtered scope before group minimums" counts={scope.diagnostics} />
        <p>Score and odds issues count canonical selections. Multiple recorded reasons are grouped together for a single losing selection.</p>
        <p>Unverified records can appear in all-time totals. Verified fixture counts, team attribution and recent windows require a usable fixture identity.</p>
      </div>
    </details>
    {!scope.error && summary.sample > 0 && <details className="my-2 rounded-md border border-white/20 p-2 text-sm text-gray-300">
      <summary className="cursor-pointer font-semibold text-white">Recent evidence in filtered scope</summary>
      <RecentLossEvidence records={scope.records} />
    </details>}
    {scope.error && <p role="alert" className="my-1 text-sm text-amber-200">{scope.error}</p>}
    {!rows.length ? <p className="rounded border border-white/20 p-3 text-sm text-gray-300">
      {scope.error ? "Correct the historical date range to view results."
        : !bets.length ? "No historical data is loaded."
        : !scope.records.length ? "No historical selections match the filters."
        : !summary.sample ? "The filtered selections have no settled wins or losses."
        : grouped.matching ? `No groups meet the minimum of ${minimum} settled selections.`
        : "No records qualify for this report view in the filtered scope."}
    </p> : <>
      <div className="w-full min-w-0 overflow-x-auto rounded-md border border-white/20" role="region" tabIndex={0} aria-label="Scrollable Loss Patterns table">
        <table aria-label="Loss Patterns results" className="w-full text-sm text-gray-200">
          <thead className="bg-white/10"><tr>
            {columns.map(([key, label]) => {
              const actual = key === "displayRate" ? "rate" : key;
              return <th key={key} scope="col" className={scoringCell}
                aria-sort={sort.key === actual ? sort.direction === "asc" ? "ascending" : "descending" : undefined}>
                {key === "interval" || key === "band" ? label :
                  <button type="button" onClick={() => sortBy(key)}>{label}{sort.key === actual && <span aria-hidden="true">
                    {sort.direction === "asc" ? " ↑" : " ↓"}
                  </span>}</button>}
              </th>;
            })}
            <th scope="col" className={scoringCell}>Details</th>
          </tr></thead>
          <tbody className="divide-y divide-white/10">
            {rows.map(group => {
              const key = `${viewKey}:${group.key}`;
              const open = expanded.has(key);
              const detailId = `${id}-${encodeURIComponent(key)}`;
              return <Fragment key={key}>
                <tr>
                  <th scope="row" className={`${scoringCell} font-semibold`}>{group.label}</th>
                  {columns.slice(1).map(([field]) => <td key={field} className={scoringCell}><GroupMetric group={group} field={field} /></td>)}
                  <td className={scoringCell}><button type="button" className={scoringAction}
                    aria-expanded={open} aria-controls={open ? detailId : undefined} onClick={() => toggle(key)}
                    aria-label={`${open ? "Hide" : "Show"} details for ${group.label}${group.competition ? `, ${group.competition}` : ""}`}>
                    {open ? "Hide" : "Details"}
                  </button></td>
                </tr>
                {open && <tr id={detailId}><td className="border-t border-white/20 bg-[#191e27] p-2" colSpan={columns.length + 1}>
                  <LossPatternsDetails records={group.records} />
                </td></tr>}
              </Fragment>;
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-2"><ScoringPager label="Loss Patterns pagination" page={page} pages={pages} onChange={setPage} /></div>
    </>}
  </section>;
}
