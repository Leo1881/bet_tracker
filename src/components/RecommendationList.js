import {useState} from "react";
import {isTicketReady} from "../services/finalSelectionService";

const columns = {
  match:"Match", league:"League", user:"Your pick", pick:"Engine pick", type:"Type",
  score:"Model score / 100", risk:"Risk", odds:"Odds", status:"Status",
};
const riskRank = {Low:1, Medium:2, High:3};
const filters = {
  "All fixtures":()=>true,
  "Recommendations only":row=>!row.avoid,
  "AVOID only":row=>row.avoid,
  "Ticket-ready only":row=>row.ready,
  "Agree":row=>row.status==="Agree",
  "Different":row=>row.status==="Different",
};

function listRow(rec) {
  const card = rec.primary || rec.bestBet;
  const pick = card?.recommendation?.bet;
  const avoid = !pick || /^(avoid|no clear)/i.test(pick);
  const verdict = rec.proposedBetVerdict;
  const user = rec.proposedBetLabel || rec.proposedSelection?.BET_SELECTION;
  const agrees = verdict?.category ? verdict.category === "Agree" : verdict?.agrees;
  const status = avoid ? "AVOID" : !user || agrees == null ? null : agrees ? "Agree" : "Different";
  const score = card?.recommendation?.modelScore ?? card?.recommendation?.confidence ?? rec.confidence;
  const price = Number(card?.actualMarketOdds ?? rec.odds);
  return {
    match:rec.match, league:[rec.country,rec.league].filter(Boolean).join(" · "), user, pick,
    type:avoid ? null : card.type, score:!avoid && Number.isFinite(score) ? score : null,
    risk:avoid ? null : card.riskLevel, odds:!avoid && Number.isFinite(price) && price>1 ? price : null,
    status, avoid, ready:!avoid && isTicketReady(card), id:rec.sourceRow,
    warning:card?.oddsTrapWarning?.isTrap || rec.oddsTrapOnBestBet,
    warningText:card?.oddsTrapWarning?.message, reason:verdict?.reason,
  };
}

export default function RecommendationList({recommendations, preference, onPreference}) {
  const [filter,setFilter] = useState("All fixtures");
  const [band,setBand] = useState("");
  const [risk,setRisk] = useState("");
  const [sort,setSort] = useState({key:"score",dir:-1});
  const rows = recommendations.map(listRow);
  if (!rows.length) return <p>No recommendations yet. Run “Fetch &amp; Analyze New Bets”.</p>;
  const totals = {Fixtures:rows.length, Recommendations:rows.filter(row=>!row.avoid).length,
    AVOIDs:rows.filter(row=>row.avoid).length, "Ticket-ready":rows.filter(row=>row.ready).length};
  const visible = rows.filter(row=>{
    if (!filters[filter](row) || (risk && risk !== row.risk)) return false;
    if (!band) return true;
    return row.score != null && band === (row.score >= 70 ? "High" : row.score >= 50 ? "Medium" : "Low");
  });
  const value = row=>sort.key==="risk" ? riskRank[row.risk] : row[sort.key];
  visible.sort((a,b)=>{
    const x=value(a), y=value(b);
    if (x==null || y==null) return Number(x==null)-Number(y==null);
    return sort.dir*(typeof x==="number" ? x-y : x.localeCompare(y));
  });
  function order(key) {
    setSort({key,dir:key===sort.key ? -sort.dir : ["score","odds"].includes(key) ? -1 : 1});
  }
  return <div className="space-y-4">
    <dl className="grid grid-cols-2 gap-2 md:grid-cols-4">
      {Object.entries(totals).map(([label,total])=>
        <div key={label} className="rounded-lg bg-white/5 px-4 py-3">
          <dt className="text-sm text-gray-300">{label}</dt>
          <dd className="text-xl font-semibold text-white">{total}</dd>
        </div>)}
    </dl>
    <div className="flex flex-wrap gap-2">
      {Object.keys(filters).map(name=><button type="button" key={name} aria-pressed={name===filter}
        className={name===filter?"tracker-primary":"tracker-button"} onClick={()=>setFilter(name)}>{name}</button>)}
    </div>
    <div className="flex flex-wrap items-center gap-3 text-sm text-gray-300">
      {onPreference && <label>Which 50 games <select className="tracker-control" value={preference} onChange={e=>onPreference(e.target.value)}>
        <option value="confidence">Top 50 by confidence</option><option value="league_mix">League mix</option>
      </select></label>}
      <label>Model score <select className="tracker-control" value={band} onChange={e=>setBand(e.target.value)}>
        <option value="">All scores</option><option value="High">70 and above</option>
        <option value="Medium">50 to below 70</option><option value="Low">Below 50</option>
      </select></label>
      <label>Risk <select className="tracker-control" value={risk} onChange={e=>setRisk(e.target.value)}>
        <option value="">All risks</option>{Object.keys(riskRank).map(r=><option key={r}>{r}</option>)}
      </select></label>
      <button type="button" className="tracker-button" onClick={()=>{setFilter("All fixtures"); setRisk(""); setBand("");}}>Clear filters</button>
      <span role="status">Showing {visible.length} of {rows.length}</span>
    </div>
    {!visible.length ? <p>No fixtures match these filters.</p> :
      <div className="tracker-table overflow-x-auto">
        <table aria-label="Recommendation list" className="w-full text-left text-sm text-gray-200">
          <thead className="bg-white/10"><tr>{Object.entries(columns).map(([key,label])=>
            <th key={key} scope="col" className="p-3" aria-sort={sort.key!==key?"none":sort.dir===1?"ascending":"descending"}>
              <button type="button" onClick={()=>order(key)}>{label}{sort.key===key && (sort.dir===1?" ↑":" ↓")}</button>
            </th>)}</tr></thead>
          <tbody className="divide-y divide-white/10">{visible.map(row=>
            <tr key={row.id ?? row.match} className="hover:bg-white/5">
              <th scope="row" className="p-3 font-medium text-white">{row.match}</th>
              <td className="p-3">{row.league}</td><td className="p-3">{row.user || "—"}</td>
              <td className="p-3 font-semibold">{row.pick || "—"}
                {row.ready && <span className="block text-xs text-teal-300">Ticket-ready</span>}
                {row.warning && <span className="block text-xs text-amber-300" title={row.warningText}>⚠ Odds trap</span>}
              </td>
              <td className="p-3">{row.type || "—"}</td>
              <td className="p-3 tabular-nums">{row.score?.toFixed(1) ?? "—"}</td>
              <td className="p-3">{row.risk || "—"}</td><td className="p-3">{row.odds ?? "—"}</td>
              <td title={row.reason} className={`p-3 font-semibold ${row.avoid?"text-red-300":row.status==="Agree"?"text-green-300":"text-amber-300"}`}>{row.status || "—"}</td>
            </tr>)}</tbody>
        </table>
      </div>}
  </div>;
}
