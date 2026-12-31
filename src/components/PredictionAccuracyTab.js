import {forebetVersion} from "../services/forebetService";
import {hybridVersion} from "../services/hybrid10Service";
import { useEffect, useState } from "react";
import { TabContentSkeleton } from "./SkeletonLoader";
import ErrorDisplay from "./ErrorDisplay";
import { ScoringPager, ScoringTable } from "./ScoringTeamDetails";

const labels = {primary: "Primary", secondary: "Secondary", tertiary: "Tertiary", bestBet: "Best Bet", ai: "AI pick"};
const outcomeLabels = {
  correct: "Correct", incorrect: "Incorrect", push: "Push", pending: "Awaiting final score", unscorable: "Could not score",
};
const emptyFilters = {from: "", to: "", market: "", engine: ""};
const engineLabel = engine => engine === forebetVersion ? "Hybrid 10 (v7) + Forebet" : engine === hybridVersion
  ? "Hybrid 10 (v7, Rule A)"
  : engine === "recommendation-v6@hybrid10-draw20-no-under-forebet1" ? "Hybrid 10 (v6) + Forebet"
  : engine === "recommendation-v6@hybrid10-draw20-no-under"
  ? "Hybrid 10 (v6, draw limit 20%, no Under)"
  : engine === "recommendation-v5@hybrid10-no-under" ? "Hybrid 10 (v5, no Under)" : engine.replace(/^recommendation-/, "");
const rate = value => value == null ? "—" : `${value.toFixed(1)}%`;
const fraction = (correct, total) => total ? `${rate(100 * correct / total)} (${correct}/${total})` : "—";

export default function PredictionAccuracyTab() {
  const [view, setView] = useState("Overview");
  const [draft, setDraft] = useState(emptyFilters);
  const [request, setRequest] = useState({...emptyFilters, page: 1});
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const invalidRange = draft.from && draft.to && draft.from > draft.to;

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    const params = new URLSearchParams(request);
    async function load() {
      try {
        const response = await fetch(`/api/betslip-recommendations/tier-accuracy?${params}`, {signal: controller.signal});
        if (!response.ok) throw new Error("Failed to load prediction accuracy.");
        const next = await response.json();
        if (!Array.isArray(next.engines) || (request.engine && !next.activity)) {
          throw new Error("Restart the updated backend to load engine versions, then refresh this page.");
        }
        if (!controller.signal.aborted) setReport(next);
      } catch (err) {
        if (!controller.signal.aborted) setError(err.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    load();
    return () => controller.abort();
  }, [request, revision]);

  function applyFilters(event) {
    event.preventDefault();
    if (!invalidRange) setRequest({...draft, page: 1});
  }

  function resetFilters() {
    setDraft(emptyFilters);
    setRequest({...emptyFilters, page: 1});
  }

  const refresh = () => setRevision(value => value + 1);
  return <section className="tracker-panel space-y-5" aria-labelledby="prediction-accuracy-heading">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h3 id="prediction-accuracy-heading" className="tracker-heading">Prediction Accuracy</h3>
        <p className="mt-1 text-sm text-gray-300">Original recommendations saved for live fixtures, scored against the recorded final score.</p>
      </div>
      <button type="button" className="tracker-button" onClick={refresh} disabled={loading}>Refresh</button>
    </div>

    <form onSubmit={applyFilters} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_1.2fr_1.5fr_auto] xl:items-end">
      <label className="min-w-0 text-sm">Fixture date from
        <input type="date" className="tracker-control" value={draft.from}
          onChange={event => setDraft({...draft, from: event.target.value})} />
      </label>
      <label className="min-w-0 text-sm">Fixture date to
        <input type="date" className="tracker-control" value={draft.to}
          onChange={event => setDraft({...draft, to: event.target.value})} />
      </label>
      <label className="min-w-0 text-sm">Primary market
        <select className="tracker-control" value={draft.market}
          onChange={event => setDraft({...draft, market: event.target.value})}>
          <option value="">All markets</option>
          {report?.markets.map(market => <option key={market}>{market}</option>)}
        </select>
      </label>
      <label className="min-w-0 text-sm">Engine version
        <select className="tracker-control" value={draft.engine}
          onChange={event => setDraft({...draft, engine: event.target.value})}>
          <option value="">All versions</option>
          <option value={hybridVersion}>{engineLabel(hybridVersion)}</option>
          {report?.engines?.filter(engine => engine !== hybridVersion).map(engine => <option key={engine} value={engine}>{engineLabel(engine)}</option>)}
        </select>
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="tracker-primary" disabled={Boolean(invalidRange) || loading}>Apply filters</button>
        <button type="button" className="tracker-button" onClick={resetFilters}>Reset</button>
      </div>
    </form>
    {invalidRange && <p role="alert" className="text-sm text-amber-200">End date must be on or after the start date.</p>}

    <nav aria-label="Prediction accuracy views" className="grid grid-cols-2 gap-1 rounded-xl bg-black/20 p-1 md:grid-cols-4">
      {["Overview", "Performance", "Missed Opportunities", "Prediction History"].map(name =>
        <button key={name} type="button" aria-pressed={view === name} onClick={() => setView(name)}
          className={`rounded-lg px-2 py-2 text-sm font-semibold ${view === name
            ? "bg-teal-300 text-slate-950" : "text-gray-200 hover:bg-white/10"}`}>
          {name}
        </button>)}
    </nav>
    {loading ? <TabContentSkeleton lines={3} /> :
      error ? <ErrorDisplay message={error} onRetry={refresh} title="Failed to load accuracy data" variant="inline" /> :
      report && <AccuracyReport view={view} engine={request.engine} report={report} onPage={page => setRequest(previous => ({...previous, page}))} />}
  </section>;
}

function AccuracyReport({report, engine, onPage, view}) {
  const primary = report.primary;
  const marketRows = report.markets.filter(market => primary.byMarket[market]).map(market => {
    const stats = primary.byMarket[market];
    return {key: market, values: [market, stats.correct, stats.incorrect, stats.total, rate(stats.accuracy)]};
  });
  return <div className="space-y-5">
    {view === "Overview" && <>
    {report.activity && <section className="tracker-card">
      <h4 className="font-semibold">{engineLabel(engine)} · Saved live runs across all dates and markets</h4>
      <p className="text-sm text-gray-200">Fixtures with original runs: {report.activity.originals} · Fixtures with repeat runs: {report.activity.repeats}</p>
      <p className="mt-1 text-sm text-gray-300">
        {!report.activity.originals && !report.activity.repeats && !report.engines.includes(engine)
          ? "No saved live runs found for this version. Check which version uploaded the betslip."
          : "Accuracy counts the original live pick for each fixture. Repeat runs keep the original pick and its engine unchanged."}
      </p>
    </section>}
    <section className="tracker-card">
      <h4 className="font-semibold">Primary recommendation accuracy</h4>
      <p className="my-1 text-4xl font-bold tabular-nums text-white">{rate(primary.accuracy)}</p>
      <p className="text-sm text-gray-200">{primary.correct} correct out of {primary.total} settled picks</p>
      {!primary.total && <p className="mt-2 text-sm text-gray-300">No Primary picks could be settled in this view.</p>}
      <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-gray-300">
        <div className="flex gap-1"><dt>Incorrect</dt><dd className="font-semibold">{primary.incorrect}</dd></div>
        {["push", "pending", "unscorable"].map(key => <div key={key} className="flex gap-1">
          <dt>{outcomeLabels[key]}</dt><dd className="font-semibold tabular-nums">{primary[key]}</dd>
        </div>)}
      </dl>
      <p className="mt-2 text-xs text-gray-400">Pushes, picks awaiting a final score, and picks that could not be scored are excluded from accuracy.</p>
    </section>

    {report.opportunities && <section className="tracker-card">
      <h4 className="font-semibold">Recommendation coverage · All markets</h4>
      <p className="my-1 text-2xl font-bold">{fraction(report.opportunities.recommended, report.opportunities.settled)}</p>
      <p className="text-sm text-gray-300">Settled fixtures with a primary recommendation · {report.opportunities.correct} missed wins</p>
    </section>}
    </>}
    {view === "Missed Opportunities" && (report.opportunities
      ? <MissedOpportunities data={report.opportunities} />
      : <p>Restart the updated backend to see missed opportunities.</p>)}

    {view === "Performance" && <>

    {!!report.byEngine?.length && <ScoringTable title="Primary accuracy by engine version"
      headers={["Engine", "Correct", "Incorrect", "Settled", "Awaiting score", "Accuracy"]}
      rows={report.byEngine.map(stats => ({key: stats.engine, values: [
        engineLabel(stats.engine), stats.correct, stats.incorrect, stats.total, stats.pending, rate(stats.accuracy),
      ]}))} />}

    {!!marketRows.length && <ScoringTable title="Primary accuracy by market"
      headers={["Market", "Correct", "Incorrect", "Settled", "Accuracy"]} rows={marketRows} />}

    <ScoringTable title="Accuracy by pick type" headers={["Pick type", "Correct", "Evaluated picks", "Accuracy", "Push", "Awaiting score", "Could not score"]}
      rows={Object.entries(labels).map(([key, label]) => {
        const stats = report[key];
        return {key, values: [label, stats.correct, stats.total, rate(stats.accuracy), stats.push, stats.pending, stats.unscorable]};
      })} />

    </>}
    {view === "Prediction History" && <>
    <section className="space-y-2">
      <p className="text-sm text-gray-300">Each comparison uses fixtures where both picks could be scored. Saved AI opinions have no separate capture timestamp.</p>
      <ScoringTable title="Same-fixture comparisons with Primary"
        headers={["Alternative", "Shared fixtures", "Primary on shared fixtures", "Alternative on shared fixtures", "Only alternative correct", "Only Primary correct", "Both incorrect"]}
        rows={Object.entries(report.pairs).map(([key, pair]) => ({key, values: [
          labels[key], pair.total, fraction(pair.primaryCorrect, pair.total), fraction(pair.alternativeCorrect, pair.total),
          pair.alternativeOnly, pair.primaryOnly,
          pair.total - pair.primaryCorrect - pair.alternativeOnly,
        ]}))} />
    </section>

    {report.fixtureCount > 0 ? <section className="min-w-0 space-y-2">
      <ScoringTable title={`Saved picks · ${report.fixtureCount} ${report.fixtureCount === 1 ? "fixture" : "fixtures"}`}
        headers={["Fixture date", "Fixture", "Final score", ...Object.values(labels)]}
        rows={report.fixtures.map(fixture => ({key: fixture.id, values: [
          fixture.date, `${fixture.home} vs ${fixture.away}`, fixture.score?.join("–") ?? "—",
          ...Object.keys(labels).map(key => {
            const pick = fixture.picks[key];
            return pick ? <>{pick.label}<span className="block text-xs text-gray-400">{outcomeLabels[pick.outcome]}</span></> : "—";
          }),
        ]}))} />
      {report.pages > 1 && <ScoringPager page={report.page} pages={report.pages} onChange={onPage} label="Saved picks pagination" />}
    </section> : <p className="text-sm text-gray-300">No saved recommendations match these filters.</p>}
    </>}
  </div>;
}

export function MissedOpportunities({data}) {
  const [page, setPage] = useState(1);
  const pages = Math.ceil(data.missed.length / 10);
  const metrics = [
    ["Missed wins", data.correct], ["Avoided losses", data.incorrect],
    ["Missed opportunity rate", fraction(data.correct, data.total)],
    ["Recommendation coverage", fraction(data.recommended, data.settled)],
  ];
  const breakdown = (title, column, groups) => <ScoringTable title={title}
    headers={[column, "Missed wins", "Avoided losses", "Missed rate", "Pending", "Push", "Unscorable"]}
    rows={groups.map(g=>({key:g.name, values:[
      column === "Engine" ? engineLabel(g.name) : g.name, g.correct, g.incorrect,
      rate(g.accuracy), g.pending, g.push, g.unscorable,
    ]}))} />;
  return <section className="tracker-card min-w-0 space-y-4" aria-label="Missed Opportunities">
    <h4 className="text-lg font-semibold">Missed Opportunities</h4>
    <p className="text-sm text-gray-300">When the original pick was AVOID, how often did your selection win?
      {" "}Each fixture counts once using the first saved selection with a confirmed result.
      {" "}Date and engine filters apply. AVOID has no primary market.</p>
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {metrics.map(([name,value])=><div key={name} className="rounded-lg bg-white/5 p-3">
        <dt className="text-sm text-gray-300">{name}</dt>
        <dd className="text-xl font-semibold tabular-nums">{value}</dd>
      </div>)}
    </dl>
    <p className="text-sm text-gray-200">{data.recommended} recommendations across {data.settled} settled fixtures.
      {" "}{data.avoids} total AVOIDs · {data.pending} pending · {data.push} pushes · {data.unscorable} unscorable</p>
    <p className="text-xs text-gray-400">Missed rate counts wins divided by wins plus losses on your AVOID selections. These results do not affect prediction accuracy.</p>
    {data.missed.length ? <ScoringTable title="Missed winning opportunities"
      headers={["Date","Fixture","Betslip","Your pick","Final score","Engine","Reason for AVOID"]}
      rows={data.missed.slice((page-1)*10, page*10).map(m=>({key:m.id,values:[m.date, m.home+" vs "+m.away, m.slip || "—",
        m.label, m.score.join("–"), engineLabel(m.engine),
        <span className="block min-w-48 whitespace-normal">{m.reason}</span>]}))}/>
      : <p>No missed wins recorded for these filters.</p>}
    {pages > 1 && <ScoringPager page={page} pages={pages} onChange={setPage} label="Missed wins pagination" />}
    {data.avoids > 0 && <>
      {breakdown("AVOIDs by your market","Market",data.markets)}
      {breakdown("AVOIDs by engine version","Engine",data.engines)}
    </>}
  </section>;
}
