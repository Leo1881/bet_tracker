import { useMemo, useState } from "react";
import { outcomeLabels } from "../services/dashboardService";
import { avoidEvidenceDetails, avoidVenues } from "../services/avoidReportService";
import { performanceSampleLabel } from "../services/performanceReportService";
import { ScoringPager, ScoringTable } from "./ScoringTeamDetails";

export const avoidPercent = value => value == null ? "—" : `${value.toFixed(1)}%`;
const value = number => number ?? "—";
const format = item => [item.fixtures, item.settled, item.wins, item.losses, avoidPercent(item.lossRate),
  performanceSampleLabel(item.settled)];
const headers = ["Verified fixtures", "Settled selections", "Wins", "Losses", "Selection loss rate", "Sample size"];

export function AvoidListingDetails({entry}) {
  return <div className="space-y-1 text-sm text-gray-200">
    <p className="font-semibold text-white">Explicit active entry · {entry.name}</p>
    <ul className="space-y-1">
      {[...entry.origins].map(([source, row]) => {
        const note = row?.NOTE ?? row?.note ?? row?.NOTES ?? row?.notes ?? row?.REASON ?? row?.reason;
        return <li key={source}>
          {source === "manual" ? "Manual listing"
            : source === "pinned" ? "Pinned configuration"
            : source === "dynamic" ? "Dynamic policy" : source}
          {note ? ` · ${note}` : ""}
        </li>;
      })}
    </ul>
    {entry.origins.has("dynamic") && <div>
      <p>Legacy policy statistics · {value(entry.sample)} matches · {value(entry.wins)} W / {value(entry.losses)} L · {avoidPercent(entry.lossRate)} loss</p>
      {entry.conditions.length > 0 && <p>Conditions satisfied · {entry.conditions.map(([sample, rate]) =>
        `At least ${sample} legacy matches and at least ${rate}% loss`).join(" · ")}</p>}
    </div>}
    <p>{entry.matches.length} canonical historical {entry.matches.length === 1 ? "identity matches" : "identities match"} this entry under the existing policy.
      {entry.matches.length > 1 && " Each identity has a separate historical record."}</p>
  </div>;
}

function SelectionHistory({records, scores}) {
  const [requested, setPage] = useState(1);
  const pageSize = 10;
  const pages = Math.max(1, Math.ceil(records.length / pageSize));
  const page = Math.min(requested, pages);
  return <div className="grid gap-2">
    <ScoringTable title="Historical selection records" headers={["Date", "Country", "Competition", "Opponent", "Venue", "Market selection", "Selection result", "Fixture score H–A"]}
      rows={records.slice((page - 1) * pageSize, page * pageSize).map(item => ({key: item.key, values: [
        item.date, item.countryLabel, item.leagueLabel, item.opponent, avoidVenues[item.venue],
        item.marketLabel, item.outcome === "conflict" ? "Conflicting" : item.outcome[0].toUpperCase() + item.outcome.slice(1),
        scores.get(item.fixtureKey)?.join("–") ?? "—",
      ]}))} />
    {pages > 1 && <ScoringPager page={page} pages={pages} onChange={setPage} label="Selection history pagination" />}
  </div>;
}

export function AvoidEvidenceDetails({team, venue, scores}) {
  const details = useMemo(() => avoidEvidenceDetails(team, venue), [team, venue]);
  return <div className="grid gap-2">
    <h4 className="font-semibold text-white">Historical evidence · {team.name} · {team.countryLabel} / {team.leagueLabel}</h4>
    {!details.records.length && <p className="text-sm text-gray-300">No verified historical selections match this venue, market and date scope.</p>}
    <ScoringTable title="Venue evidence in selected market and period" headers={["Venue", ...headers]}
      rows={details.split.map(item => ({key: item.key, values: [item.label, ...format(item)]}))} />
    <p className="text-sm text-gray-300">
      {avoidVenues[venue]} fixture outcomes · {details.overall.allWon} all selections won · {details.overall.allLost} all selections lost · {details.overall.mixed} mixed
    </p>
    <p className="text-sm text-gray-300">{details.overall.nonBinary} non-binary outcomes · {details.overall.conflicts} conflicting selections</p>
    <dl className="flex flex-wrap gap-x-3 text-sm text-gray-300">
      {["pending", "void", "push", "unknown"].map(outcome => <div key={outcome} className="flex gap-1">
        <dt>{outcomeLabels[outcome]}</dt><dd>{details.overall.outcomes[outcome]}</dd>
      </div>)}
    </dl>
    <ScoringTable title="Recent settled selections" headers={["Window", "Settled selections", "Wins", "Losses", "Selection loss rate"]}
      rows={details.recent.map(item => ({key: item.limit, values: [
        `Last ${item.limit}`, item.settled, item.wins, item.losses, avoidPercent(item.lossRate),
      ]}))} />
    {details.records.length > 0 && <>
      <ScoringTable title="Market family aggregates" headers={["Market family", ...headers]}
        rows={details.families.map(item => ({key: item.key, values: [item.label, ...format(item)]}))} />
      <ScoringTable title="Exact market selections" headers={["Market selection", ...headers]}
        rows={details.exact.map(item => ({key: item.key, values: [item.label, ...format(item)]}))} />
      <SelectionHistory key={`${venue}:${details.records[0]?.key}:${details.records.at(-1)?.key}`} records={details.records} scores={scores} />
    </>}
  </div>;
}

export function ActiveAvoidDetails({entry, byTeam, venue, scores}) {
  const [selected, setSelected] = useState("");
  const key = entry.matches.length === 1 ? entry.matches[0] : selected;
  const team = byTeam.get(key);
  return <div className="grid gap-2">
    <AvoidListingDetails entry={entry} />
    {!entry.matches.length && <p className="text-sm text-gray-300">Historical evidence unavailable.</p>}
    {entry.matches.length > 1 && <label className="text-sm text-gray-200">
      Inspect canonical historical identity
      <select className="ml-2 rounded border border-white/20 bg-[#202631] p-1 text-white" value={selected} onChange={event => setSelected(event.target.value)}>
        <option value="">Choose an identity</option>
        {entry.matches.map(key => {
          const item = byTeam.get(key);
          return <option value={key} key={key}>{item.name} · {item.countryLabel} / {item.leagueLabel}</option>;
        })}
      </select>
    </label>}
    {team && <AvoidEvidenceDetails key={team.key} team={team} venue={venue} scores={scores} />}
  </div>;
}
