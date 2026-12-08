import { useMemo, useState } from "react";
import { compareDatedSelections } from "../services/dashboardService";
import { recentLossSelections } from "../services/lossPatternsReportService";
import { ScoringPager, ScoringTable } from "./ScoringTeamDetails";

export const lossPercent = value => value === null ? "—" : `${value.toFixed(1)}%`;
export const lossInterval = interval => interval ? interval.map(lossPercent).join("–") : "—";

export function RecentLossEvidence({records}) {
  const {periods, tiedDays} = useMemo(() => recentLossSelections(records), [records]);
  return <div className="grid gap-1">
    <ScoringTable title="Recent settled selections" headers={["Period", "Settled", "Wins", "Losses", "Loss rate", "95% Wilson interval"]}
      rows={periods.map(period => ({key: period.limit, values: [
        `Last ${period.limit}`, period.sample, period.wins, period.losses, lossPercent(period.rate), lossInterval(period.interval),
      ]}))} />
    {tiedDays > 0 && <p className="text-sm text-gray-300">
      {tiedDays} dates contain multiple selections. Same-day chronology is unverified. Fixture identity and exact selection determine the display order.
    </p>}
  </div>;
}

function oddsText(record) {
  const {price, source, references, ambiguous, invalid} = record.odds;
  return <>
    <div>{price === null ? ambiguous ? "Ambiguous price" : invalid ? "Invalid price" : "Selection price unavailable"
      : `${price} · ${source}`}</div>
    <div className="text-xs text-gray-300">
      ODDS1 {references.home.join(", ") || "—"} · ODDS2 {references.away.join(", ") || "—"} (straight-win odds)
    </div>
  </>;
}

function mechanismText(record) {
  const mechanism = record.mechanism;
  if (!mechanism) return "—";
  if (mechanism.difference == null) return mechanism.label;
  const difference = Number(mechanism.difference.toFixed(4));
  return <>{mechanism.label}<br />{mechanism.actual} goals · {difference > 0 ? "+" : ""}{difference} vs {mechanism.line}</>;
}

export default function LossPatternsDetails({records}) {
  const [requested, setPage] = useState(1);
  const ordered = useMemo(() => [...records].sort((a, b) =>
    Number(!a.date) - Number(!b.date) || compareDatedSelections(b, a)), [records]);
  const size = 10;
  const pages = Math.max(1, Math.ceil(ordered.length / size));
  const page = Math.min(requested, pages);
  return <div className="grid gap-2">
    <RecentLossEvidence records={records} />
    <ScoringTable title="Historical selection records"
      headers={["Date", "Competition", "Fixture", "Exact market", "Attributed venue", "Recorded odds", "Verified H–A score", "Selection result", "Recorded reasons", "Derived loss mechanism"]}
      rows={ordered.slice((page - 1) * size, page * size).map(record => ({
        key: record.key,
        values: [
          record.date ?? "Unresolved", [record.countryLabel, record.leagueLabel].filter(Boolean).join(" · ") || "—",
          `${record.home || "—"} vs ${record.away || "—"}`, record.marketLabel || "Unknown",
          record.scopedParticipants.map(item => `${item.name} (${item.venue})`).join(", ") || "Unattributed",
          oddsText(record), record.score?.join("–") ?? "Unavailable",
          record.outcome === "conflict" ? `Conflict · ${record.conflictingOutcomes.join(" / ")}` : record.outcome,
          record.reasons.map(([, reason]) => reason).join(" / ") || "—", mechanismText(record),
        ],
      }))} />
    {pages > 1 && <ScoringPager label="Selection history pagination" page={page} pages={pages} onChange={setPage} />}
  </div>;
}
