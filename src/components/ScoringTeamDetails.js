import { useMemo, useState } from "react";
import { performanceSampleLabel } from "../services/performanceReportService";
import { scoringChronology, scoringMetrics, scoringStats, scoringTrends, scoringVenues } from "../services/scoringReportService";

export const scoringCell = "whitespace-nowrap px-2 py-1.5 text-left";
export const scoringAction = "rounded-md border border-white/25 px-2.5 py-1.5 text-sm font-semibold text-blue-100 hover:bg-white/10 disabled:opacity-40";
export const formatScoring = (value, kind) => value == null ? "—" : kind === "average"
  ? value.toFixed(2) : kind === "rate" ? `${value.toFixed(1)}%` : value;

export function ScoringTable({title, headers, rows}) {
  return <div className="max-w-full overflow-x-auto">
    <table aria-label={title} className="w-full text-sm text-gray-200">
      <caption className="px-2 py-1 text-left font-semibold text-white">{title}</caption>
      <thead className="bg-white/10"><tr>{headers.map(label => <th key={label} scope="col" className={scoringCell}>{label}</th>)}</tr></thead>
      <tbody className="divide-y divide-white/10">{rows.map(({key, values}) => <tr key={key}>
        {values.map((value, index) => index === 0
          ? <th key={headers[index]} scope="row" className={`${scoringCell} font-medium`}>{value}</th>
          : <td key={headers[index]} className={scoringCell}>{value}</td>)}
      </tr>)}</tbody>
    </table>
  </div>;
}

export function ScoringPager({page, pages, onChange, label}) {
  return <div role="group" aria-label={label} className="flex flex-wrap items-center gap-2 text-sm text-gray-300">
    <button type="button" className={scoringAction} disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</button>
    <span>Page {page} of {pages}</span>
    <button type="button" className={scoringAction} disabled={page >= pages} onClick={() => onChange(page + 1)}>Next</button>
  </div>;
}

function FixtureHistory({fixtures}) {
  const [requestedPage, setPage] = useState(1);
  const size = 10;
  const pages = Math.max(1, Math.ceil(fixtures.length / size));
  const page = Math.min(requestedPage, pages);
  const offset = (page - 1) * size;
  return <div className="grid gap-2">
    <ScoringTable title="Recorded fixture history" headers={["Date", "Country", "Competition", "Opponent", "Venue", "Scored", "Conceded", "Total", "BTTS", "Over 1.5", "Over 2.5", "Over 3.5"]}
      rows={fixtures.slice(offset, offset + size).map(fixture => ({key: fixture.key, values: [
        fixture.date, fixture.countryLabel, fixture.leagueLabel, fixture.opponent, scoringVenues[fixture.venue],
        fixture.scored, fixture.conceded, fixture.totalGoals, fixture.scored > 0 && fixture.conceded > 0 ? "Yes" : "No",
        ...[1.5, 2.5, 3.5].map(line => fixture.totalGoals > line ? "Yes" : "No"),
      ]}))} />
    {pages > 1 && <ScoringPager label="Fixture history pagination" page={page} pages={pages} onChange={setPage} />}
  </div>;
}

const trendMetrics = scoringMetrics.slice(0, 7);
const periodValues = data => trendMetrics.map(([key, , kind]) => formatScoring(data.metrics[key], kind));

export default function ScoringTeamDetails({entry, venue, benchmark, allHistory, rankingName}) {
  const {team, fixtures, stats, rank, eligible} = entry;
  const chrono = useMemo(() => scoringChronology(fixtures), [fixtures]);
  const split = useMemo(() => Object.entries(scoringVenues).map(([key, label]) => [
    key, label, key === venue ? stats : scoringStats(team[key]),
  ]), [team, venue, stats]);
  const historical = useMemo(() => scoringStats(allHistory[venue]), [allHistory, venue]);
  const latest = chrono.recent[1];
  const trends = scoringTrends(latest, historical);
  const goalsHeaders = trendMetrics.map(([, label]) => label);
  const rates = [
    ["BTTS Yes", stats.bttsYes], ["BTTS No", stats.bttsNo],
    ["Clean sheets", stats.cleanSheets], ["Failed to score", stats.failedToScore],
  ];
  return <div className="grid gap-2 border-t border-white/20 bg-[#191e27] p-2 text-sm text-gray-200">
    <p className="font-semibold text-white">{scoringVenues[venue]} · {stats.sample} recorded fixtures · {performanceSampleLabel(stats.sample)}</p>
    <ScoringTable title="Venue breakdown in selected period" headers={["Venue", "Fixtures", "Sample size", ...goalsHeaders]}
      rows={split.map(([key, label, record]) => ({key, values: [label, record.sample, performanceSampleLabel(record.sample), ...periodValues(record)]}))} />
    <ScoringTable title="Goal-line outcomes" headers={["Goal line", "Fixtures", "Over", "Over rate", "Over Wilson", "Under", "Under rate", "Under Wilson"]}
      rows={Object.entries(stats.lines).map(([line, data]) => ({key: line, values: [
        line, data.sample, data.over, formatScoring(data.overRate, "rate"), formatScoring(data.overWilson, "rate"),
        data.under, formatScoring(data.underRate, "rate"), formatScoring(data.underWilson, "rate"),
      ]}))} />
    <ScoringTable title="BTTS and team outcomes" headers={["Outcome", "Count", "Fixtures", "Rate"]}
      rows={rates.map(([label, count]) => ({key: label, values: [
        label, count, stats.sample, formatScoring(stats.sample ? 100 * count / stats.sample : null, "rate"),
      ]}))} />
    <ScoringTable title="Total goal distribution" headers={["Total goals", "Count", "Rate"]}
      rows={stats.distribution.map((count, index) => ({key: index, values: [
        index === 6 ? "6+" : index, count, formatScoring(stats.sample ? 100 * count / stats.sample : null, "rate"),
      ]}))} />

    <ScoringTable title="Recent recorded fixtures in selected period" headers={["Window", "Fixtures", ...goalsHeaders]}
      rows={chrono.recent.map(item => ({key: item.limit, values: [`Last ${item.limit}`, item.sample, ...periodValues(item)]}))} />
    <ScoringTable title="Recent versus all history in this competition and venue" headers={["Period", "Fixtures", ...goalsHeaders]}
      rows={[
        {key: "recent", values: ["Last 10 within selected period", latest.sample, ...periodValues(latest)]},
        {key: "history", values: ["All history", historical.sample, ...periodValues(historical)]},
        {key: "change", values: ["Recent change", "—", ...trendMetrics.map(([key, , kind]) => {
          const value = trends[key];
          return value === null ? "—" : `${value > 0 ? "+" : ""}${value.toFixed(kind === "rate" ? 1 : 2)} ${kind === "rate" ? "pp" : "goals"}`;
        })]},
      ]} />
    <p className="px-2 text-gray-300">The periods can overlap. Rate changes are percentage points.</p>
    <ScoringTable title="Streaks within recorded fixtures" headers={["Goal line", "Current streak", "Longest Over", "Longest Under"]}
      rows={chrono.streaks.map(item => ({key: item.line, values: [
        item.line, item.outcome ? `${item.current} ${item.outcome}` : "—", item.longest.Over, item.longest.Under,
      ]}))} />
    <p className="px-2 text-gray-300">Streaks use the recorded fixture sequence.
      {chrono.tiedDays > 0 && <> Same-day order is unverified on {chrono.tiedDays} fixture dates. A deterministic fixture identity tie-break is used.</>}
    </p>
    <ScoringTable title="Competition benchmark in selected period"
      headers={["Competition", "Fixtures", "Home goals / fixture", "Away goals / fixture", "Total goals / fixture", "Over 1.5", "Over 2.5", "Over 3.5", "BTTS Yes"]}
      rows={[{key: team.competition, values: [
        `${team.countryLabel} · ${team.leagueLabel}`, benchmark.sample,
        ...["scored", "conceded", "total"].map(key => formatScoring(benchmark.metrics[key], "average")),
        ...["over1.5", "over2.5", "over3.5", "btts"].map(key => formatScoring(benchmark.metrics[key], "rate")),
      ]}]} />
    <p className="px-2">League rank {rank ?? "—"} of {eligible} eligible teams · {rankingName} · {scoringVenues[venue]}</p>
    <FixtureHistory key={`${venue}:${chrono.newest[0]?.key}:${chrono.newest.at(-1)?.key}`} fixtures={chrono.newest} />
  </div>;
}
