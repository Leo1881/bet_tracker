import { useId, useMemo, useState } from "react";
import {
  limitTopTeams, prepareTopTeamsReport, rankTopTeams, topTeamsDefaultSort,
  topTeamsDefaults, topTeamsFilterOptions, topTeamsQualification, topTeamsVenues,
} from "../services/topTeamsReportService";

const percent = value => value === null ? "—" : `${value.toFixed(1)}%`;
const score = value => value === null ? "—" : value.toFixed(1);
const control = "mt-1 w-full min-w-0 rounded-lg border border-white/25 bg-[#202631] px-3 py-2 text-white";
const action = "rounded-lg border border-white/25 px-3 py-2 text-sm font-semibold text-blue-100 hover:bg-white/10";
const grid = "xl:grid xl:grid-cols-[3.4rem_minmax(7rem,1.3fr)_minmax(7rem,1fr)_minmax(7rem,1fr)_4.4rem_4.4rem_4.8rem_4.5rem_4.3rem_5.2rem_4.4rem_5rem] xl:items-center xl:gap-2";
const columns = [
  ["rank", "Rank"], ["team", "Team"], ["competition", "Country / league"],
  ["market", "Best market"], ["winRate", "Win rate"], ["wins", "Wins / losses"],
  ["sample", "Settled"], ["fixtures", "Fixtures"], ["wilson", "Wilson"],
  ["recent", "Last 10"], ["composite", "Composite"], [null, "Details"],
];
const venueOptions = Object.entries(topTeamsVenues);

const sampleThresholds = [5, 10, 15, 20, 30, 50, 100];

function SampleSizeLabel({sample}) {
  if (sample < 5) return null;
  let label = "Larger sample";
  if (sample < 10) label = "Very small sample";
  else if (sample < 20) label = "Small sample";
  else if (sample < 30) label = "Moderate sample";
  return <span className="block text-xs text-gray-300">{label}</span>;
}

function QualificationExclusions({excluded, filters}) {
  const reasons = [
    ["Insufficient sample", excluded.sample, `Requires at least ${filters.minimum} settled selections in a matching market and venue.`],
    ["Missing dated evidence", excluded.missingDates, "Requires dated settled selections in a market that meets the sample minimum."],
    ["Outside activity window", excluded.inactivity, `Requires a qualifying market with activity within ${filters.days} days of the reference date.`],
    ["Blacklisted", excluded.blacklist, "Enable Show blacklisted teams to include these teams."],
  ];
  return <div role="group" aria-label="Qualification exclusions" className="my-4 rounded-lg border border-white/20 p-3 text-sm text-gray-200">
    <p className="font-semibold text-white">Qualification exclusions</p>
    <p className="mt-1 text-gray-300">Each matching team is counted under its first unmet requirement.</p>
    <dl className="mt-2 grid grid-cols-2 gap-3 lg:grid-cols-4">
      {reasons.map(([label, count, detail]) => <div key={label}>
        <dt>{label}</dt>
        <dd className="font-semibold tabular-nums text-white">{count}</dd>
        {count > 0 && <dd className="text-xs text-gray-300">{detail}</dd>}
      </div>)}
    </dl>
  </div>;
}

function FilterSelect({label, value, options, onChange}) {
  return <label className="min-w-0 text-sm text-gray-200">
    {label}
    <select className={control} value={value ?? ""} onChange={event => onChange(event.target.value)}>
      {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
    </select>
  </label>;
}

function RecentPerformance({stats}) {
  return <div className="mt-3 space-y-1 text-sm text-gray-200">
    {stats.recent.map(({limit, winRate, sample, wins, losses}) => <p key={limit}>
      Last {limit} · {percent(winRate)} · {wins} W / {losses} L · {sample} settled
    </p>)}
    <p className="mt-2">Last settled fixture {stats.lastActivity ?? "unavailable"}
      {stats.daysSinceActivity !== null && ` · ${stats.daysSinceActivity} days before reference`}</p>
    {stats.unresolvedDates > 0 && <p>{stats.unresolvedDates} settled selections with unresolved dates</p>}
    {stats.ambiguousDays > 0 && <p>Same-day order is unverified on {stats.ambiguousDays} fixture dates.</p>}
  </div>;
}

function MarketDetails({team, current, filters}) {
  return <div className="grid gap-3 py-3">
    {team.markets.map(market => <article key={market.key} className="rounded-lg border border-white/20 bg-[#191e27] p-3">
      <h4 className="font-semibold text-white">
        {market.label}
        {market.key === current && <span className="ml-2 text-sm text-sky-200">Ranked market</span>}
      </h4>
      <div className="mt-3 grid gap-3 lg:grid-cols-3">
        {venueOptions.map(([venue, label]) => {
          const stats = market.stats[venue];
          const qualification = topTeamsQualification(stats, filters);
          return <section key={venue} aria-label={`${market.label}, ${label}`}
            className={`min-w-0 rounded-lg border p-3 ${filters.venue === venue ? "border-sky-400/70" : "border-white/20"}`}>
            <h5 className="mb-2 font-semibold text-white">{label}</h5>
            <p className="text-sm text-gray-200">{stats.fixtures} fixtures · {stats.sample} settled · {stats.wins} W / {stats.losses} L</p>
            <SampleSizeLabel sample={stats.sample} />
            <p className="text-sm text-gray-200">{percent(stats.winRate)} win rate · {percent(stats.wilson)} Wilson</p>
            <p className="text-sm text-gray-200">
              {score(stats.composite)} composite · {stats.volume} volume · {percent(stats.recent[0].winRate)} recent
            </p>
            <p className="mt-2 text-sm text-sky-100">{qualification.sample ? "Sample qualifies" : "Insufficient sample"}
              {" · "}{qualification.activity ? "Activity qualifies" : stats.lastActivity ? "Outside activity window" : "No dated settled evidence"}</p>
            <RecentPerformance stats={stats} />
          </section>;
        })}
      </div>
    </article>)}
  </div>;
}

function Metric({label, children}) {
  return <div role="cell" className="min-w-0 text-sm tabular-nums text-gray-100">
    <span className="block text-xs text-gray-300 xl:sr-only">{label}</span>
    {children}
  </div>;
}

function TeamRow({row, position, expanded, onToggle, filters, alternativeSort}) {
  const {team, market, stats, rank} = row;
  const detailsId = useId();
  return <div role="rowgroup" className="rounded-xl border border-white/20 bg-white/5 xl:rounded-lg">
    <div role="row" className={`${grid} grid grid-cols-2 gap-3 p-3 sm:grid-cols-4 xl:px-3 xl:py-2`}>
      <div role="cell" className="order-first col-span-2 flex items-center gap-2 text-sm font-semibold text-sky-200 xl:col-span-1 xl:block">
        <span aria-label={`Composite rank ${rank}`}>#{rank}</span>
        {alternativeSort && <span className="block text-xs font-normal text-gray-300">Pos. {position}</span>}
      </div>
      <div role="cell" className="col-span-2 min-w-0 break-words font-semibold text-white xl:col-span-1">
        {team.name}
        {team.blacklisted && <span className="mt-1 block text-xs font-normal text-amber-200">
          Blacklisted{team.blacklistReason && ` · ${team.blacklistReason}`}
        </span>}
      </div>
      <div role="cell" className="col-span-2 min-w-0 break-words text-sm text-gray-300 xl:col-span-1">
        {team.countryLabel} · {team.leagueLabel}
      </div>
      <div role="cell" className="col-span-2 min-w-0 break-words text-sm font-semibold text-blue-200 xl:col-span-1">{market.label}</div>
      <Metric label="Win rate">{percent(stats.winRate)}</Metric>
      <Metric label="Wins / losses">{stats.wins} / {stats.losses}</Metric>
      <Metric label="Settled selections">{stats.sample}<SampleSizeLabel sample={stats.sample} /></Metric>
      <Metric label="Unique fixtures">{stats.fixtures}</Metric>
      <Metric label="Wilson">{percent(stats.wilson)}</Metric>
      <Metric label="Last 10">
        {percent(stats.recent[0].winRate)} <span className="block text-xs text-gray-300">n={stats.recent[0].sample}</span>
      </Metric>
      <Metric label="Composite">{score(stats.composite)}</Metric>
      <div role="cell">
        <button type="button" onClick={onToggle} aria-expanded={expanded}
          aria-controls={expanded ? detailsId : undefined} aria-label={`${expanded ? "Hide" : "Show"} market details for ${team.name}, ${team.leagueLabel}, ${team.countryLabel}`}
          className={action}>{expanded ? "Hide" : "Details"}</button>
      </div>
      <div role="cell" className="col-span-full flex h-2 overflow-hidden rounded-full bg-rose-400 xl:hidden"
        aria-label={`${stats.wins} wins and ${stats.losses} losses`}>
        <span aria-hidden="true" className="bg-emerald-400" style={{width: `${stats.winRate}%`}} />
      </div>
    </div>
    {expanded && <div role="row" id={detailsId} className="border-t border-white/20 px-3">
      <div role="cell"><MarketDetails team={team} current={market.key} filters={filters} /></div>
    </div>}
  </div>;
}

export default function TopTeamsTab({selections, blacklist}) {
  const [filters, setFilters] = useState(topTeamsDefaults);
  const [sort, setSort] = useState(topTeamsDefaultSort);
  const [expanded, setExpanded] = useState(() => new Set());
  const report = useMemo(() => prepareTopTeamsReport(selections, blacklist), [selections, blacklist]);
  const options = useMemo(() => topTeamsFilterOptions(report.teams, filters.country), [report, filters.country]);
  const ranking = useMemo(() => rankTopTeams(report, filters), [report, filters]);
  const rows = useMemo(() => limitTopTeams(ranking.ranked, sort, filters.limit), [ranking, sort, filters.limit]);
  const activeCount = Object.keys(topTeamsDefaults).filter(key => filters[key] !== topTeamsDefaults[key]).length;
  const alternativeSort = sort.key !== "rank" || sort.direction !== "asc";

  function change(key, value) {
    setFilters(previous => {
      const compatibleLeague = key !== "country" || report.teams.some(team =>
        (!value || team.country === value) && team.league === previous.league);
      return {...previous, [key]: value, league: key === "league" ? value : compatibleLeague ? previous.league : ""};
    });
  }

  function sortBy(key) {
    setSort(previous => {
      const defaultDirection = ["rank", "team", "competition", "market"].includes(key) ? "asc" : "desc";
      const reversed = previous.direction === "asc" ? "desc" : "asc";
      return {key, direction: previous.key === key ? reversed : defaultDirection};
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

  return <section aria-labelledby="top-teams-heading" className="rounded-xl border border-white/20 bg-white/5 p-3 text-white sm:p-5">
    <h2 id="top-teams-heading" className="text-2xl font-bold">Top Teams</h2>
    <p className="text-gray-300">Historical team and market performance</p>
    <p className="mt-2 text-sm text-gray-200" role="status">
      {ranking.ranked.length} qualifying of {ranking.matching} matching teams · {rows.length} displayed · Reference date {report.referenceDate ?? "unavailable"}
    </p>
    {report.unresolvedDates > 0 && <p className="mt-1 text-sm text-gray-300">
      Unresolved fixture dates: {report.unresolvedDates} selections.
      {" "}{report.unresolvedSettledDates} settled selections are excluded from activity and recent periods.
    </p>}
    <details className="mt-4 rounded-lg border border-white/20 p-3 text-sm text-gray-200">
      <summary className="cursor-pointer font-semibold text-white">Ranking methodology</summary>
      <div className="mt-3 space-y-2">
        <p>Composite = 50% Wilson lower bound + 30% volume + 20% last-10 selection win rate. Volume is two points per settled win, capped at 100. The composite is unavailable without dated settled evidence.</p>
        <p>Wilson uses the standard 95% lower bound. Selections from one fixture can be correlated, so the bound and composite are descriptive ranking measures. Composite rank uses Wilson, raw win rate, settled sample and stable identity to break ties.</p>
        <p>Straight wins count for the selected team. 1X counts for the home team and X2 for the away team. These codes refer to fixture positions. Double Chance 12 and goals selections count once for each participant, at their actual fixture venue. Draw-only and ambiguous picks are excluded.</p>
        <p>Only recorded wins and losses contribute to performance. Unresolved fixture dates are excluded from activity and recent windows. The fixture count requires a verified fixture identity. Same-day order is unverified and uses the dashboard’s deterministic fixture, selection and outcome tie-break.</p>
        <p>Sample and activity requirements apply to each specific market and venue. Historical blacklist visibility applies to this report. Analytics and Bet Analysis keep their legacy Top 40 indicators.</p>
      </div>
    </details>

    <div aria-label="Top Teams filters" role="group" className="my-4 rounded-xl border border-white/20 p-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="min-w-0 text-sm text-gray-200">Team search
          <input type="search" className={control} value={filters.search} onChange={event => change("search", event.target.value)} />
        </label>
        <FilterSelect label="Country" value={filters.country} options={[["", "All countries"], ...options.countries]} onChange={value => change("country", value)} />
        <FilterSelect label="League" value={filters.league} options={[["", "All leagues"], ...options.leagues]} onChange={value => change("league", value)} />
        <FilterSelect label="Specific market" value={filters.market} options={[["", "Best qualifying market"], ...options.markets]} onChange={value => change("market", value)} />
        <FilterSelect label="Venue" value={filters.venue} options={venueOptions} onChange={value => change("venue", value)} />
        <FilterSelect label="Minimum settled sample" value={filters.minimum} options={sampleThresholds.map(value => [value, value])} onChange={value => change("minimum", Number(value))} />
        <FilterSelect label="Activity window" value={filters.days} options={[[30, "30 days"], [60, "60 days"], [90, "90 days"], [180, "180 days"], ["", "All historical activity"]]} onChange={value => change("days", value ? Number(value) : null)} />
        <FilterSelect label="Ranking limit" value={filters.limit} options={[[20, "Top 20"], [40, "Top 40"], [60, "Top 60"], [100, "Top 100"], ["", "All qualifying teams"]]} onChange={value => change("limit", value ? Number(value) : null)} />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm text-gray-100">
          <input type="checkbox" checked={filters.showBlacklisted} onChange={event => change("showBlacklisted", event.target.checked)} />
          Show blacklisted teams
        </label>
        <span className="text-sm text-gray-300">{activeCount} active {activeCount === 1 ? "filter" : "filters"}</span>
        <button type="button" className={action} onClick={() => setFilters(topTeamsDefaults)}>Reset filters</button>
        <button type="button" className={action} onClick={() => {
          setSort(topTeamsDefaultSort);
          change("limit", topTeamsDefaults.limit);
        }}>Reset to default ranking</button>
      </div>
    </div>

    <QualificationExclusions excluded={ranking.excluded} filters={filters} />
    {!rows.length ? <p className="rounded-lg border border-white/20 p-4 text-gray-200">
      {ranking.matching ? "No matching teams qualify. The exclusion counts above show which requirements prevented them from appearing." : "No teams match the selected filters."}
    </p> : <>
      <div className="mb-3 grid gap-3 sm:grid-cols-2 xl:hidden">
        <FilterSelect label="Sort teams by" value={sort.key} options={columns.filter(([key]) => key)} onChange={sortBy} />
        <FilterSelect label="Sort direction" value={sort.direction} options={[["asc", "Ascending"], ["desc", "Descending"]]} onChange={direction => setSort(previous => ({...previous, direction}))} />
      </div>
      <div role="table" aria-label="Top Teams rankings" className="space-y-2">
        <div role="rowgroup" className="hidden xl:block">
          <div role="row" className={`${grid} px-3 py-2 text-xs font-semibold text-gray-200`}>
            {columns.map(([key, label]) => <div role="columnheader" key={label}
              aria-sort={key === sort.key ? (sort.direction === "asc" ? "ascending" : "descending") : undefined}>
              {key ? <button type="button" onClick={() => sortBy(key)} className="text-left hover:text-white">
                {label}{key === sort.key && <span aria-hidden="true">{sort.direction === "asc" ? " ↑" : " ↓"}</span>}
              </button> : label}
            </div>)}
          </div>
        </div>
        {rows.map((row, index) => <TeamRow key={row.team.key} row={row} position={index + 1}
          alternativeSort={alternativeSort} expanded={expanded.has(row.team.key)} onToggle={() => toggle(row.team.key)} filters={filters} />)}
      </div>
    </>}
  </section>;
}
