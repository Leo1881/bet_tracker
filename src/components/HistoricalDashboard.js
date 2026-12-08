import { memo, useMemo, useState } from "react";
import FilterControls from "./FilterControls";
import {
  activeDashboardFilterCount, dashboardFilterOptions, defaultMinimumSample,
  outcomeLabels, summarizeDashboard, validateWinRateRange,
} from "../services/dashboardService";

const cardClass = "min-w-0 rounded-xl border border-white/20 bg-white/5 p-4";
const valueClass = "mt-1 break-words text-xl font-semibold tabular-nums text-white sm:text-2xl";
const sectionHeading = "mb-3 text-lg font-bold text-white";
const number = value => value.toLocaleString();
const percent = value => value === null ? "—" : `${value.toFixed(1)}%`;
const colors = {
  win: "bg-emerald-400", loss: "bg-rose-400", pending: "bg-amber-300",
  void: "bg-sky-400", push: "bg-violet-400", unknown: "bg-gray-400", conflict: "bg-orange-400",
};

function RecordDetails({record}) {
  return <p className="mt-1 text-sm text-gray-300">
    {number(record.wins)} wins · {number(record.losses)} losses · {number(record.sample)} settled
  </p>;
}

function Ranking({title, record, minimumSample}) {
  return <article className={cardClass}>
    <h3 className="text-sm font-semibold text-gray-200">{title}</h3>
    {record ? <>
      <p className={valueClass}>{record.label}</p>
      <p className="mt-1 font-semibold text-blue-200">{percent(record.winRate)} win rate</p>
      <RecordDetails record={record} />
    </> : <p className="mt-2 text-sm text-gray-300">
      Insufficient evidence. Requires {number(minimumSample)} settled selections in a group.
    </p>}
  </article>;
}

function HistoricalDashboard({history, selections, filters, onFilterChange, onReset, expanded, onToggle}) {
  const [sampleInput, setSampleInput] = useState(String(defaultMinimumSample));
  const parsedSample = Number(sampleInput);
  const minimumSample = Number.isSafeInteger(parsedSample) && parsedSample >= 1 ? parsedSample : defaultMinimumSample;
  const stats = useMemo(() => summarizeDashboard(selections, minimumSample), [selections, minimumSample]);
  const options = useMemo(() => dashboardFilterOptions(history, filters.country), [history, filters.country]);
  const outcomes = Object.entries(stats.outcomes).filter(([outcome, count]) =>
    count > 0 || ["win", "loss", "pending"].includes(outcome));
  const count = activeDashboardFilterCount(filters);
  const rangeError = validateWinRateRange(filters).error;
  const overview = [
    ["Unique market selections", number(stats.total)], ["Unique football fixtures", number(stats.fixtures)],
    ["Wins", number(stats.outcomes.win)], ["Losses", number(stats.outcomes.loss)],
    ["Pending", number(stats.outcomes.pending)], ["Overall win rate", percent(stats.overall.winRate)],
  ];

  return <div className="mx-auto mb-6 max-w-screen-2xl px-2 md:px-0">
    <FilterControls expanded={expanded} onToggle={onToggle} filters={filters}
      onChange={onFilterChange} options={options} count={count} rangeError={rangeError}
      onReset={onReset} minimumSample={sampleInput} onMinimumSampleChange={setSampleInput}
      defaultMinimumSample={defaultMinimumSample} />

    <section aria-labelledby="historical-overview" className="mb-6">
      <h2 id="historical-overview" className={sectionHeading}>Historical overview</h2>
      {stats.total === 0 && <p className="mb-3 text-sm text-gray-300" role="status">
        {rangeError ? "Correct the win-rate range to view results." : count ? "No historical selections match these filters." : "No historical selections available."}
      </p>}
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {overview.map(([label, value]) => <div key={label} className={cardClass}>
          <dt className="text-sm text-gray-200">{label}</dt>
          <dd className={valueClass}>{value}</dd>
          {label === "Overall win rate" && <dd className="mt-1 text-xs text-gray-300">
            {stats.overall.sample ? `${number(stats.overall.sample)} settled` : "No settled evidence"}
          </dd>}
        </div>)}
      </dl>
      {stats.total > 0 && <div className={`${cardClass} mt-3`}>
        <div className="flex h-2 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
          {outcomes.map(([outcome, count]) => <span key={outcome} className={colors[outcome]}
            style={{width: `${100 * count / stats.total}%`}} />)}
        </div>
        <ul aria-label="Outcome distribution" className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-gray-200">
          {outcomes.map(([outcome, count]) => <li key={outcome} className="flex items-center gap-2">
            <span aria-hidden="true" className={`h-2 w-2 rounded-full ${colors[outcome]}`} />
            {outcomeLabels[outcome]} {number(count)}
          </li>)}
        </ul>
        {stats.outcomes.conflict > 0 && <p className="mt-2 text-sm text-gray-300">
          Selections with conflicting recorded outcomes are excluded from settled performance.
        </p>}
        {stats.unverifiedFixtures > 0 && <p className="mt-2 text-sm text-gray-300">
          {number(stats.unverifiedFixtures)} selections have incomplete fixture identities and are excluded from the unique fixture count.
        </p>}
      </div>}
    </section>

    <section aria-labelledby="recent-performance" className="mb-6">
      <h2 id="recent-performance" className={sectionHeading}>Recent performance</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        {stats.recent.map(record => <article key={record.limit} className={cardClass}>
          <h3 className="text-sm font-semibold text-gray-200">Last {record.limit} settled selections{record.limit === 20 ? " · Current form" : ""}</h3>
          <p className={valueClass}>{percent(record.winRate)}</p>
          <RecordDetails record={record} />
          {!record.sample && <p className="mt-1 text-sm text-gray-300">No dated settled selections</p>}
        </article>)}
      </div>
      {(stats.ambiguousDays > 0 || stats.unresolvedDates > 0) && <p className="mt-3 text-sm text-gray-300">
        {stats.unresolvedDates > 0 && <>{number(stats.unresolvedDates)} selections with unresolved fixture dates are excluded from recent periods and streaks. </>}
        {stats.ambiguousDays > 0 && <>On {number(stats.ambiguousDays)} fixture dates, same-day order is unverified.
          Selections on those dates use a consistent tie-break, which can affect recent period cutoffs and streak length.</>}
      </p>}
    </section>

    <section aria-labelledby="historical-insights">
      <h2 id="historical-insights" className={sectionHeading}>Historical insights</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <Ranking title="Best historical market" record={stats.bestMarket} minimumSample={minimumSample} />
        <article className={cardClass}>
          <h3 className="text-sm font-semibold text-gray-200">Longest winning streak by fixture date</h3>
          <p className={valueClass}>{stats.longestStreak === null ? "—" : `${number(stats.longestStreak)} wins`}</p>
          <p className="mt-1 text-sm text-gray-300">
            {stats.longestStreak === null ? "No dated settled selections" : stats.ambiguousDays
              ? "Date-ordered estimate. Same-day completion order is unverified."
              : "Consecutive settled selection wins in fixture-date order."}
          </p>
        </article>
        <Ranking title="Lowest-performing qualifying league" record={stats.worstLeague} minimumSample={minimumSample} />
      </div>
    </section>
  </div>;
}

export default memo(HistoricalDashboard);
