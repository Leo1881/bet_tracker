import { useId, useMemo, useRef, useState } from "react";
import { fetchSheetData } from "../utils/fetchSheetData";
import {
  comboDefaults, comboOptions, comboPairEvidence, comboQualification, comboSampleLabel,
  comboVenues, jointOutcomeLabels, prepareComboReport, rankCombos,
} from "../services/swOuComboService";

const control = "mt-1 block w-full min-w-0 rounded-lg border border-white/25 bg-[#202631] px-3 py-2 text-white disabled:opacity-50";
const buttonClass = "rounded-lg border border-white/25 px-3 py-2 text-sm font-semibold text-blue-100 hover:bg-white/10 disabled:opacity-50";
const pct = value => value === null ? "—" : `${value.toFixed(1)}%`;
const score = value => value === null ? "—" : value.toFixed(1);
const grid = "xl:grid xl:grid-cols-[3rem_minmax(8rem,1fr)_minmax(11rem,1.25fr)_minmax(11rem,1.25fr)_minmax(11rem,1.25fr)_6rem] xl:items-start";
const venues = Object.entries(comboVenues);
const sampleOptions = [5, 6, 10, 15, 20, 30, 50, 100].map(n => [n, n]);
const outcomeColors = {both: "bg-emerald-400", primaryOnly: "bg-blue-400", goalsOnly: "bg-violet-400", neither: "bg-rose-400"};
const emptyHistory = {selections: [], duplicatesRemoved: 0};
const neverBlacklisted = () => false;

function Select({label, value, options, onChange, disabled = false}) {
  return <label className="min-w-0 text-sm text-gray-200">{label}
    <select className={control} value={value ?? ""} disabled={disabled}
      onChange={event => onChange(event.target.value)}>
      {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
    </select>
  </label>;
}

function RecordStats({label, stats, joint = false, activity = true}) {
  return <div className="min-w-0 break-words">
    <p className="font-semibold text-white">{label}</p>
    <p className="text-sm text-gray-200">
      {stats.sample} {joint ? "matched fixtures" : "settled fixtures"} · {comboSampleLabel(stats.sample)}
    </p>
    {stats.sample ? <>
      <p className="text-sm text-gray-200">{stats.wins} {joint ? "both won" : "won"} · {stats.losses} {joint ? "other outcomes" : "lost"}</p>
      <p className="text-sm text-gray-200">{pct(stats.rate)} success · {pct(stats.wilson)} Wilson</p>
    </> : <p className="text-sm text-gray-300">{joint ? "No matched fixture evidence" : "No settled fixture evidence"}</p>}
    {activity && <p className="mt-1 text-xs text-gray-300">
      {joint ? "Last matched fixture" : "Last settled fixture"} {stats.date ?? "unavailable"}
      {stats.days !== null && ` · ${stats.days} days before reference`}
    </p>}
  </div>;
}

function JointDistribution({joint}) {
  if (!joint.sample) return null;
  return <div className="mt-2">
    <div className="flex h-2 overflow-hidden rounded-full" aria-hidden="true">
      {Object.entries(joint.distribution).map(([key, value]) => <span key={key}
        className={outcomeColors[key]} style={{width: `${100 * value / joint.sample}%`}} />)}
    </div>
    <ul aria-label="Joint outcome distribution" className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-gray-200">
      {Object.entries(joint.distribution).map(([key, value]) => <li key={key} className="flex items-center gap-1">
        <span className={`inline-block h-2 w-2 rounded-full ${outcomeColors[key]}`} aria-hidden="true" />
        {jointOutcomeLabels[key]} {value}
      </li>)}
    </ul>
  </div>;
}

function PairDetails({pair, filters, referenceDate, best}) {
  const venueEvidence = useMemo(() => venues.map(([venue, label]) => {
    const evidence = venue === filters.venue ? pair.evidence : comboPairEvidence(pair.primary, pair.goals, venue, referenceDate);
    return {venue, label, evidence};
  }), [pair, filters.venue, referenceDate]);
  return <article className="rounded-lg border border-white/20 bg-[#191e27] p-3">
    <h4 className="font-semibold text-white">{pair.primary.label} + {pair.goals.label}
      {best && <span className="ml-2 text-sm text-sky-200">Ranked pair</span>}
    </h4>
    <div className="mt-3 grid gap-3 lg:grid-cols-3">
      {venueEvidence.map(({venue, label, evidence}) => {
        const {individualReasons, jointReasons} = comboQualification(evidence, filters);
        return <section key={venue} aria-label={`${pair.primary.label} + ${pair.goals.label}, ${label}`}
          className={`grid min-w-0 gap-3 rounded-lg border p-3 ${filters.venue === venue ? "border-sky-400/70" : "border-white/20"}`}>
          <h5 className="font-semibold text-white">{label}</h5>
          <RecordStats label={pair.primary.label} stats={evidence.primary} />
          <RecordStats label={pair.goals.label} stats={evidence.goals} />
          <div>
            <RecordStats label="Joint historical record" stats={evidence.joint} joint />
            <JointDistribution joint={evidence.joint} />
          </div>
          <div className="text-sm text-gray-200">
            <p>Individual ranking score {score(evidence.individualScore)} · Joint ranking score {score(evidence.joint.wilson)}</p>
            <p className="mt-1">{individualReasons.length ? individualReasons.join(" ") : "Qualifies for individual ranking."}</p>
            <p className="mt-1">{[...individualReasons, ...jointReasons].length
              ? jointReasons.join(" ") || "Joint ranking also requires individual qualification."
              : "Qualifies for joint ranking."}</p>
          </div>
        </section>;
      })}
    </div>
  </article>;
}

function ComboRow({entry, position, expanded, onToggle, filters, referenceDate}) {
  const {team, best, blacklisted, pairs} = entry;
  const detailsId = useId();
  const {evidence} = best;
  const rankingScore = filters.view === "joint" ? evidence.joint.wilson : evidence.individualScore;
  return <div role="rowgroup" className="rounded-xl border border-white/20 bg-white/5">
    <div role="row" className={`${grid} grid grid-cols-1 gap-3 p-3 sm:grid-cols-2`}>
      <div role="cell" className="font-semibold text-sky-200">#{position}</div>
      <div role="cell" className="min-w-0 break-words">
        <p className="font-semibold text-white">{team.name}</p>
        <p className="text-sm text-gray-300">{team.countryLabel} · {team.leagueLabel}</p>
        {blacklisted && <p className="text-sm text-amber-200">Blacklisted</p>}
      </div>
      <div role="cell"><RecordStats label={best.primary.label} stats={evidence.primary} /></div>
      <div role="cell"><RecordStats label={best.goals.label} stats={evidence.goals} /></div>
      <div role="cell">
        <RecordStats label="Joint historical record" stats={evidence.joint} joint />
        <JointDistribution joint={evidence.joint} />
        {!!best.jointReasons.length && <p className="mt-1 text-xs text-amber-200">
          {evidence.joint.sample < filters.minJoint ? "Insufficient joint evidence. " : ""}{best.jointReasons.join(" ")}
        </p>}
      </div>
      <div role="cell">
        <p className="text-sm text-gray-200"><span className="xl:sr-only">Ranking score </span>{score(rankingScore)}</p>
        <button type="button" className={`${buttonClass} mt-2`} aria-expanded={expanded}
          aria-controls={expanded ? detailsId : undefined}
          aria-label={`${expanded ? "Hide" : "Show"} combo details for ${team.name}, ${team.leagueLabel}, ${team.countryLabel}`}
          onClick={onToggle}>{expanded ? "Hide" : "Details"}</button>
      </div>
    </div>
    {expanded && <div role="row" id={detailsId} className="border-t border-white/20 p-3">
      <div role="cell" className="grid gap-3">
        {pairs.map(pair => <PairDetails key={pair.key} pair={pair} filters={filters}
          referenceDate={referenceDate} best={pair.key === best.key} />)}
      </div>
    </div>}
  </div>;
}

export default function SwOuComboTab({history = emptyHistory, onBetsRefresh, isTeamBlacklisted = neverBlacklisted}) {
  const [filters, setFilters] = useState(comboDefaults);
  const [expanded, setExpanded] = useState(() => new Set());
  const [refresh, setRefresh] = useState({loading: false, error: "", date: null});
  const refreshing = useRef(false);
  const report = useMemo(() => prepareComboReport(history), [history]);
  const options = useMemo(() => comboOptions(report.teams, filters.country, filters.mode), [report, filters.country, filters.mode]);
  const ranking = useMemo(() => rankCombos(report, filters, isTeamBlacklisted), [report, filters, isTeamBlacklisted]);
  const {diagnostics} = report;
  const {rows, matching, qualifying, excluded} = ranking;
  const invalidRate = filters.minRate === "" || !Number.isFinite(Number(filters.minRate)) ||
    Number(filters.minRate) < 0 || Number(filters.minRate) > 100;

  function change(key, value) {
    setFilters(previous => {
      const next = {...previous, [key]: value};
      if (key === "country") next.league = "";
      if (key === "mode") next.primary = "";
      return next;
    });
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
      const rows = await fetchSheetData("Sheet1", {fallbackToDatabase: false});
      if (!Array.isArray(rows) || !rows.length) throw new Error("Sheet1 returned no historical selections.");
      onBetsRefresh(rows);
      setRefresh({loading: false, error: "", date: new Date()});
    } catch (error) {
      setRefresh(previous => ({...previous, loading: false, error: error.message || "Sheet1 refresh failed."}));
    } finally {
      refreshing.current = false;
    }
  }

  return <section aria-labelledby="combo-heading" className="rounded-xl border border-white/20 bg-white/5 p-3 text-white sm:p-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 id="combo-heading" className="text-2xl font-bold">Combo Analysis</h2>
        <p className="text-sm text-gray-300">Historical market pairs and recorded joint outcomes</p>
      </div>
      <button type="button" className={buttonClass} disabled={refresh.loading} onClick={refreshSheet}>
        {refresh.loading ? "Refreshing Sheet1…" : "Refresh from Sheet1"}
      </button>
    </div>
    <p className="mt-2 text-sm text-gray-300" role="status">
      {refresh.date ? `Last refreshed ${refresh.date.toLocaleString()}` : "Sheet1 has not been refreshed in this tab."}
    </p>
    {refresh.error && <p role="alert" className="mt-2 rounded-lg border border-amber-400/60 p-3 text-sm text-amber-100">
      {refresh.error}{diagnostics.raw > 0 && " Showing the previous historical results."}
    </p>}
    <div className="mt-4 space-y-1 text-sm text-gray-300">
      <p>Reference date {report.referenceDate ?? "unavailable"} · {diagnostics.raw} source rows · {diagnostics.selections} historical selection records</p>
      <p>{diagnostics.duplicatesRemoved} duplicates removed · {diagnostics.conflicts} conflicting outcomes · {diagnostics.unresolvedDates} unresolved dates</p>
      <p>{diagnostics.attributed} attributable selections · {diagnostics.excluded} excluded from attribution · {diagnostics.settledAttributed} attributable wins and losses</p>
    </div>
    <details className="mt-4 rounded-lg border border-white/20 p-3 text-sm text-gray-200">
      <summary className="cursor-pointer font-semibold">Ranking methodology</summary>
      <div className="mt-2 space-y-2">
        <p>Individual rankings use the harmonic mean of the two exact markets’ 95% Wilson lower bounds. Joint rankings use the separate Wilson lower bound for both selections winning on matched fixtures. Both scores are on a 0–100 scale.</p>
        <p>Joint success is the share of matched fixtures where both selections won. It describes recorded historical selections, with incomplete team and competition coverage, and does not estimate future probability.</p>
        <p>Individual ties favour the larger of the two pairs’ smaller settled samples. Joint ties favour more matched fixtures. Remaining ties use exact market keys and stable country, league and team identity.</p>
        <p>Activity checks each exact market’s last settled fixture and, for joint rankings, the last matched fixture. Samples use the full recorded history in the selected venue. Sample labels describe volume.</p>
      </div>
    </details>

    <div role="group" aria-label="Combo filters" className="my-4 rounded-xl border border-white/20 p-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Select label="Combo mode" value={filters.mode} options={[["SW", "SW + O/U"], ["DC", "DC + O/U"]]} onChange={value => change("mode", value)} />
        <Select label="Ranking view" value={filters.view} options={[["individual", "Individual market-pair rankings"], ["joint", "Joint historical rankings"]]} onChange={value => change("view", value)} />
        <Select label="Venue" value={filters.venue} options={venues} onChange={value => change("venue", value)} />
        <label className="text-sm text-gray-200">Team search
          <input type="search" className={control} value={filters.search} onChange={event => change("search", event.target.value)} />
        </label>
        <Select label="Country" value={filters.country} options={[["", "All countries"], ...options.countries]} onChange={value => change("country", value)} />
        <Select label="League" value={filters.league} disabled={!filters.country}
          options={[["", filters.country ? "All leagues" : "Select a country"], ...options.leagues]} onChange={value => change("league", value)} />
        <Select label="Primary market" value={filters.primary} options={[["", "All primary markets"], ...options.primary]} onChange={value => change("primary", value)} />
        <Select label="Goals market" value={filters.goals} options={[["", "All goal lines"], ...options.goals]} onChange={value => change("goals", value)} />
        <Select label="Minimum primary sample" value={filters.minPrimary} options={sampleOptions} onChange={value => change("minPrimary", Number(value))} />
        <Select label="Minimum goals sample" value={filters.minGoals} options={sampleOptions} onChange={value => change("minGoals", Number(value))} />
        <Select label="Minimum joint sample" value={filters.minJoint} options={sampleOptions} onChange={value => change("minJoint", Number(value))} />
        <label className="text-sm text-gray-200">Minimum individual success (%)
          <input type="number" min="0" max="100" step="any" className={control} value={filters.minRate}
            aria-invalid={invalidRate} onChange={event => change("minRate", event.target.value)} />
        </label>
        <Select label="Activity window" value={filters.days} options={[["", "All historical activity"], ...[30, 60, 90, 180].map(n => [n, `${n} days`])]}
          onChange={value => change("days", value ? Number(value) : null)} />
        <Select label="Display limit" value={filters.limit} options={[...[10, 20, 35, 50, 100].map(n => [n, n]), ["", "All"]]}
          onChange={value => change("limit", value ? Number(value) : null)} />
      </div>
      {invalidRate && <p className="mt-2 text-sm text-amber-200">Enter a historical success threshold from 0% to 100%.</p>}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm text-gray-200">
          <input type="checkbox" checked={filters.showBlacklisted} onChange={event => change("showBlacklisted", event.target.checked)} />
          Show blacklisted teams
        </label>
        <button type="button" className={buttonClass} onClick={() => setFilters(comboDefaults)}>Reset filters</button>
      </div>
    </div>

    <p className="text-sm text-gray-200" role="status">
      {matching} matching · {qualifying} qualifying · {matching - qualifying} excluded · {rows.length} displayed
    </p>
    <p className="mt-1 text-sm text-gray-300">
      {excluded.individual} outside individual requirements · {excluded.joint} outside joint requirements · {excluded.blacklist} blacklisted
    </p>
    {!rows.length ? <div className="mt-3 rounded-lg border border-white/20 p-4 text-sm text-gray-200">
      {!diagnostics.raw ? "No historical data is loaded. Refresh Sheet1 to load historical selections."
        : !matching ? "No teams have both market types for the selected filters and venue."
        : "No teams qualify under the current requirements. Review the exclusion counts and filters."}
      {filters.view === "joint" && !!excluded.joint && <button type="button" className={`${buttonClass} ml-2 mt-2`}
        onClick={() => change("view", "individual")}>View individual market evidence</button>}
    </div> : <div role="table" aria-label="Combo rankings" className="mt-3 space-y-2">
      <div role="rowgroup" className="hidden xl:block">
        <div role="row" className={`${grid} gap-3 px-3 text-sm font-semibold text-gray-300`}>
          {["Rank", "Team", "Primary market", "Goals market", "Joint evidence", "Ranking score"].map(label =>
            <div key={label} role="columnheader">{label}</div>)}
        </div>
      </div>
      {rows.map((entry, index) => <ComboRow key={entry.team.key} entry={entry} position={index + 1}
        expanded={expanded.has(entry.team.key)} onToggle={() => toggle(entry.team.key)}
        filters={filters} referenceDate={report.referenceDate} />)}
    </div>}
  </section>;
}
