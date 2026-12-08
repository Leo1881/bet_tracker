import { Fragment, useId, useMemo, useRef, useState } from "react";
import { fetchSheetData } from "../utils/fetchSheetData";
import {
  activeDefaultSort, avoidDefaults, avoidFixtureScores, avoidGeoOptions, avoidPage, avoidVenues,
  evidenceDefaultSort, filterActiveAvoidList, filterAvoidEvidence, prepareAvoidHistory, prepareAvoidMembership,
  scopeAvoidEvidence, validAvoidRefresh,
} from "../services/avoidReportService";
import { ActiveAvoidDetails, AvoidEvidenceDetails, AvoidListingDetails, avoidPercent } from "./AvoidTeamDetails";
import { ScoringPager, scoringAction, scoringCell } from "./ScoringTeamDetails";

const control = "mt-1 block w-full min-w-0 rounded-md border border-white/25 bg-[#202631] px-2 py-1.5 text-sm text-white";
const activeColumns = [["name", "Team"], ["country", "Country"], ["league", "Competition"], ["source", "Source"],
  ["sample", "Legacy matches"], ["wins", "Legacy wins"], ["losses", "Legacy losses"], ["lossRate", "Legacy loss rate"]];
const evidenceColumns = [["name", "Team"], ["country", "Country"], ["league", "Competition"], ["status", "Blacklist status"],
  ["fixtures", "Verified fixtures"], ["settled", "Settled selections"], ["wins", "Wins"], ["losses", "Losses"],
  ["lossRate", "Selection loss rate"], ["mixed", "Mixed fixtures"]];
const allDiagnostics = [
  ["raw", "Source rows"], ["canonical", "Canonical selections"], ["duplicates", "Duplicates removed"],
  ["conflicts", "Conflicts"], ["nonBinary", "Non-binary selections"], ["unresolvedDates", "Unresolved dates"],
  ["missingIdentities", "Missing usable fixture identities"], ["missingFields", "Missing teams or geography"],
  ["ambiguous", "Ambiguous or unsupported selections"], ["attributed", "Attributable selections"], ["settled", "Attributable settled selections"],
  ["fixtures", "Verified settled fixtures"], ["mixed", "Mixed fixtures across attributable selections"],
];

function Select({label, options, value, onChange, children}) {
  return <label className="min-w-0 text-sm text-gray-200">{label}
    <select className={control} value={value} onChange={event => onChange(event.target.value)}>
      {options?.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      {children}
    </select>
  </label>;
}

function Counts({labels, data}) {
  return <dl className="flex flex-wrap gap-x-3 gap-y-1">
    {labels.map(([key, label]) => <div key={key} className="flex gap-1">
      <dt>{label}</dt><dd className="font-semibold text-white">{data[key]}</dd>
    </div>)}
  </dl>;
}

function cellValue(row, field) {
  if (field === "country") return row.countryLabel || "—";
  if (field === "league") return row.leagueLabel || "—";
  if (field === "status") return row.status === "active" ? "Matches active entry" : "Unlisted";
  if (field === "lossRate") return avoidPercent(row.lossRate);
  return row[field] ?? "—";
}

export default function AvoidTeamsTab({bets, history, effectiveBlacklist, manualBlacklist, dynamicAvoidList, onBetsRefresh}) {
  const [filters, setFilters] = useState(avoidDefaults);
  const [sort, setSort] = useState(activeDefaultSort);
  const [requested, setPage] = useState(1);
  const [expanded, setExpanded] = useState(() => new Set());
  const [refresh, setRefresh] = useState({loading: false, error: "", date: null});
  const refreshing = useRef(false);
  const id = useId();
  const {view, country, days, from, to, market, venue, league, status, source, search, minimum, pageSize} = filters;
  const activeView = view === "active";
  const report = useMemo(() => prepareAvoidHistory(history), [history]);
  const membership = useMemo(() => prepareAvoidMembership(report.teams, effectiveBlacklist, manualBlacklist, dynamicAvoidList),
    [report.teams, effectiveBlacklist, manualBlacklist, dynamicAvoidList]);
  const geo = useMemo(() => avoidGeoOptions(activeView ? membership.active : report.teams, country),
    [activeView, membership.active, report.teams, country]);
  const scope = useMemo(() => scopeAvoidEvidence(report, {days, from, to, market}), [report, days, from, to, market]);
  const evidence = useMemo(() => filterAvoidEvidence(scope, membership, {country, league, search, status, venue, minimum}),
    [scope, membership, country, league, search, status, venue, minimum]);
  const activeRows = useMemo(() => filterActiveAvoidList(membership, {country, league, search, source}),
    [membership, country, league, search, source]);
  const qualifying = activeView ? activeRows : evidence.rows;
  const {rows, page, pages} = useMemo(() => avoidPage(qualifying, sort, requested, pageSize), [qualifying, sort, requested, pageSize]);
  const hasExpandedRows = expanded.size > 0;
  const scores = useMemo(() => hasExpandedRows ? avoidFixtureScores(bets) : new Map(), [hasExpandedRows, bets]);
  const columns = activeView ? activeColumns : evidenceColumns;

  function change(key, next) {
    setFilters(previous => {
      const result = {...previous, [key]: next};
      if (key === "country" && next && previous.league && JSON.parse(previous.league)[0] !== next) result.league = "";
      if (key === "view") {
        result.country = "";
        result.league = "";
      }
      return result;
    });
    if (key === "view") setSort(next === "active" ? activeDefaultSort : evidenceDefaultSort);
    setPage(1);
  }

  function sortBy(key) {
    setSort(previous => ({key, direction: previous.key === key
      ? previous.direction === "asc" ? "desc" : "asc"
      : ["name", "country", "league", "source", "status"].includes(key) ? "asc" : "desc"}));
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
    setFilters(avoidDefaults);
    setSort(activeDefaultSort);
    setPage(1);
    setExpanded(new Set());
  }

  async function refreshSheet() {
    if (refreshing.current) return;
    refreshing.current = true;
    setRefresh(previous => ({...previous, loading: true, error: ""}));
    try {
      const fetched = await fetchSheetData("Sheet1", {fallbackToDatabase: false});
      if (!validAvoidRefresh(fetched)) throw new Error("Sheet1 returned an empty or invalid historical snapshot.");
      onBetsRefresh(fetched);
      setRefresh({loading: false, error: "", date: new Date()});
    } catch (error) {
      setRefresh(previous => ({...previous, loading: false, error: error.message || "Sheet1 refresh failed."}));
    } finally {
      refreshing.current = false;
    }
  }

  return <section className="min-w-0 rounded-xl border border-white/20 bg-white/5 p-3 text-white sm:p-4" aria-labelledby={`${id}-heading`}>
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div>
        <h2 className="text-xl font-bold" id={`${id}-heading`}>Avoid Teams</h2>
        <p className="text-sm text-gray-300">Active blacklist entries and historical selection evidence</p>
      </div>
      <button type="button" className={scoringAction} disabled={refresh.loading} onClick={refreshSheet}>
        {refresh.loading ? "Refreshing Sheet1…" : "Refresh from Sheet1"}
      </button>
    </div>
    <p className="mt-1 text-sm text-gray-300" role="status">
      Reference date {report.referenceDate ?? "unavailable"} · {refresh.date ? `Last refreshed ${refresh.date.toLocaleString()}` : "No successful refresh in this tab"}
    </p>
    {refresh.error && <p role="alert" className="my-2 rounded-md border border-amber-400/50 p-2 text-sm text-amber-200">
      {refresh.error}{history.selections.length > 0 && " Showing the previous historical snapshot."}
    </p>}
    <div className="my-2 inline-flex gap-1 rounded-md border border-white/20 p-1" role="group" aria-label="Avoid Teams view">
      {[["active", "Active list"], ["evidence", "Historical evidence"]].map(([key, label]) => <button type="button"
        key={key} aria-pressed={view === key} onClick={() => change("view", key)}
        className={`rounded px-3 py-1 text-sm ${view === key ? "bg-[#2662a7]" : "text-gray-200 hover:bg-white/10"}`}>{label}</button>)}
    </div>
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4" role="group" aria-label="Avoid Teams filters">
      <label className="min-w-0 text-sm text-gray-200">Team search
        <input className={control} type="search" value={search} onChange={event => change("search", event.target.value)} />
      </label>
      <Select label="Country" value={country} onChange={value => change("country", value)} options={[["", "All countries"], ...geo.countries]} />
      <Select label="League" value={league} onChange={value => change("league", value)} options={[["", "All leagues"], ...geo.leagues]} />
      {activeView ? <Select label="Source" value={source} onChange={value => change("source", value)}
        options={[["", "All sources"], ...["dynamic", "manual", "pinned"].map(item => [item, item[0].toUpperCase() + item.slice(1)])]} />
        : <Select label="Blacklist status" value={status} onChange={value => change("status", value)}
          options={[["", "All teams"], ["active", "Matches active entry"], ["unlisted", "Unlisted"]]} />}
      <Select label="Venue" value={venue} onChange={value => change("venue", value)} options={Object.entries(avoidVenues)} />
      <Select label="Market" value={market} onChange={value => change("market", value)}>
        <option value="">All markets</option>
        {report.marketOptions.map(group => <optgroup key={group.label} label={group.label}>
          {group.options.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </optgroup>)}
      </Select>
      <Select label="Historical date range" value={days} onChange={value => change("days", value)}
        options={[["", "All history"], ...[30, 60, 90, 180].map(n => [n, `Last ${n} days`]), ["custom", "Custom date range"]]} />
      {days === "custom" && [["from", "Start date"], ["to", "End date"]].map(([key, label]) =>
        <label key={key} className="min-w-0 text-sm text-gray-200">{label}
          <input className={control} type="date" value={filters[key]} aria-invalid={Boolean(scope.error)}
            onChange={event => change(key, event.target.value)} />
        </label>)}
      {!activeView && <Select label="Minimum settled selections" value={minimum} onChange={value => change("minimum", Number(value))}
        options={[3, 5, 10, 15, 20, 30, 50, 100].map(n => [n, n])} />}
      <Select label="Rows per page" value={pageSize} onChange={value => change("pageSize", Number(value))}
        options={[25, 50, 100].map(n => [n, n])} />
    </div>
    <div className="my-2 flex flex-wrap items-center gap-2">
      <button type="button" className={scoringAction} onClick={reset}>Reset filters</button>
      <p role="status" className="text-sm text-gray-300">
        {activeView ? `${membership.active.length} active entries · ${activeRows.length} matching · ${rows.length} displayed`
          : scope.error ? `${report.teams.length} historical identities available · qualification unavailable`
          : `${report.teams.length} available · ${evidence.matching} matching · ${evidence.rows.length} qualifying · ${evidence.excluded} below minimum · ${rows.length} displayed`}
      </p>
    </div>
    <details className="my-2 rounded-md border border-white/20 p-2 text-sm text-gray-300">
      <summary className="cursor-pointer font-semibold text-white">Policy and historical evidence</summary>
      <div className="mt-2 space-y-1">
        <p>Legacy dynamic policy groups rows by home team, away team and league, with no dates or countries in the fixture key. A fixture counts as a policy win when any associated settled selection won.</p>
        <p>Legacy policy rates and thresholds apply to policy matches. Corrected loss rates use losing selections divided by settled selections. They describe a selective record of betting selections. Football scores are displayed separately.</p>
        <p>The existing blacklist match uses team aliases and substring matching. An active entry may match several historical identities. Each team, country and competition keeps its own evidence. Venue, date and market filters affect historical evidence only.</p>
        <p>Exact markets and family aggregates summarize the same selections. Mixed fixtures contain both winning and losing selections.</p>
      </div>
    </details>
    <details className="my-2 rounded-md border border-white/20 p-2 text-sm text-gray-300">
      <summary className="cursor-pointer font-semibold text-white">Historical data diagnostics</summary>
      <div className="mt-2 grid gap-2">
        <h4 className="font-semibold text-white">Full dataset</h4>
        <Counts labels={allDiagnostics} data={report.diagnostics} />
        <Counts labels={[["active", "Effective entries"], ["manual", "Manual memberships"], ["dynamic", "Dynamic memberships"],
          ["pinned", "Pinned memberships"], ["matched", "Historical identities matching active entries"], ["ambiguous", "Entries matching multiple identities"]]}
          data={{active: membership.active.length, manual: membership.sourceCounts.get("manual") ?? 0,
            dynamic: membership.sourceCounts.get("dynamic") ?? 0, pinned: membership.sourceCounts.get("pinned") ?? 0,
            matched: membership.teamEntries.size, ambiguous: membership.ambiguous}} />
        <p>Source memberships can overlap. Selections without a usable fixture identity or supported attribution are excluded from verified evidence. Same-day recency uses deterministic fixture and selection ordering.</p>
        <h4 className="font-semibold text-white">Filtered attributable evidence before minimum sample</h4>
        {evidence.diagnostics ? <Counts labels={[["settled", "Settled selections"], ["fixtures", "Verified fixtures"],
          ["nonBinary", "Non-binary selections"], ["conflicts", "Conflicts"], ["mixed", "Mixed fixtures"]]} data={evidence.diagnostics} />
          : <p>Filtered evidence counts are unavailable until the dates are valid.</p>}
      </div>
    </details>
    {scope.error && <p role="alert" className="my-1 text-sm text-amber-200">{scope.error}</p>}
    {!rows.length ? <p className="rounded-md border border-white/20 p-3 text-sm text-gray-300">
      {activeView ? membership.active.length ? "No active entries match the filters." : "The effective blacklist is empty."
        : scope.error ? "Correct the historical date range to view evidence."
        : !history.selections.length ? "No historical data is loaded."
        : !evidence.matching ? "No historical teams match the evidence filters."
        : `No matching teams have at least ${minimum} settled selections.`}
    </p> : <>
      <div role="region" tabIndex={0} aria-label="Scrollable Avoid Teams table" className="w-full min-w-0 overflow-x-auto rounded-md border border-white/20">
        <table aria-label={activeView ? "Active blacklist" : "Historical avoid evidence"} className="w-full text-sm text-gray-200">
          <thead className="bg-white/10"><tr>
            {columns.map(([key, label]) => <th key={key} scope="col" className={scoringCell}
              aria-sort={sort.key === key ? sort.direction === "asc" ? "ascending" : "descending" : undefined}>
              <button type="button" onClick={() => sortBy(key)}>{label}{sort.key === key && <span aria-hidden="true">
                {sort.direction === "asc" ? " ↑" : " ↓"}
              </span>}</button>
            </th>)}
            <th scope="col" className={scoringCell}>Details</th>
          </tr></thead>
          <tbody className="divide-y divide-white/10">
            {rows.map(row => {
              const key = `${view}:${row.key}`;
              const open = expanded.has(key);
              const detailId = `${id}-${encodeURIComponent(key)}`;
              return <Fragment key={key}>
                <tr>
                  {columns.map(([field], index) => index === 0
                    ? <th key={field} scope="row" className={`${scoringCell} font-semibold`}>{row.name}</th>
                    : <td key={field} className={scoringCell}>{cellValue(row, field)}</td>)}
                  <td className={scoringCell}><button type="button" className={scoringAction}
                    aria-expanded={open} aria-controls={open ? detailId : undefined} onClick={() => toggle(key)}
                    aria-label={`${open ? "Hide" : "Show"} details for ${[row.name, row.leagueLabel, row.countryLabel].filter(Boolean).join(", ")}`}>
                    {open ? "Hide" : "Details"}</button></td>
                </tr>
                {open && <tr id={detailId}><td colSpan={columns.length + 1} className="border-t border-white/20 bg-[#191e27] p-2">
                  {activeView ? <ActiveAvoidDetails entry={row} byTeam={scope.byTeam} venue={venue} scores={scores} /> : <div className="grid gap-2">
                    {row.entries.map(key => <AvoidListingDetails key={key} entry={membership.byKey.get(key)} />)}
                    <AvoidEvidenceDetails team={row} venue={venue} scores={scores} />
                  </div>}
                </td></tr>}
              </Fragment>;
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-2"><ScoringPager label="Avoid Teams pagination" page={page} pages={pages} onChange={setPage} /></div>
    </>}
  </section>;
}
