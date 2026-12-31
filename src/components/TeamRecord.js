import {useState} from "react";
import {recordsForFixture} from "./CardBettingHistory";

const minimum = 10;
const mainMarkets = ["Straight Win","Double Chance","Double Chance 12"];
const short = {"Straight Win":"SW","Double Chance":"DC","Double Chance 12":"DC 12"};

function recordRow(rec,record,scope,available) {
  const stats = new Map();
  let wins = 0, losses = 0, best = -1;
  for (const item of record[scope]) {
    wins += item.wins;
    losses += item.losses;
    if (!item.bets) continue;
    const ratio = item.wins/item.bets;
    stats.set(item.label,{...item,ratio});
    if (item.bets >= minimum) best = Math.max(best,ratio);
  }
  const bets = wins+losses;
  if (bets) stats.set("Overall",{wins,losses,bets,ratio:wins/bets});
  return {rec, ...record, stats, best, available};
}

function RecordCell({row,label}) {
  const item = row.stats.get(label);
  const recommended = row.market === label;
  const best = label !== "Overall" && item?.bets >= minimum && item.ratio === row.best;
  return <td className={`p-3 text-center tabular-nums whitespace-nowrap ${recommended ? "bg-sky-400/10" : ""}`}>
    {recommended && <span className="block text-xs text-sky-300">★ Engine</span>}
    {item ? <>
      <strong className={best ? "text-emerald-300" : "text-white"}>{best && "Best "}{(item.ratio*100).toFixed(1)}%</strong>
      <span className="block text-xs text-gray-300">{item.wins}W / {item.losses}L</span>
      {item.bets < minimum && <span className="block text-xs text-amber-300">Small sample</span>}
    </> : "—"}
  </td>;
}

export default function TeamRecord({recommendations,history}) {
  const [scope,setScope] = useState("league");
  const [sort,setSort] = useState({label:"Match",dir:1});
  if (!recommendations.length) return <p>No fixtures yet. Run “Fetch &amp; Analyze New Bets”.</p>;
  const markets = new Set(mainMarkets);
  const rows = recommendations.flatMap(rec=>{
    const {records,available} = recordsForFixture(rec,rec.bestBet || rec.primary,history);
    return records.map(record=>{
      record.overall.forEach(item=>markets.add(item.label));
      return recordRow(rec,record,scope,available);
    });
  });
  const goals = [...markets].filter(m=>!mainMarkets.includes(m)).sort((a,b)=>a.localeCompare(b,"en",{numeric:true}));
  const columns = ["Overall",...mainMarkets,...goals];
  function value(row) {
    if (sort.label==="Match") return row.rec.match;
    if (sort.label==="Team") return row.name;
    return row.stats.get(sort.label)?.ratio;
  }
  rows.sort((a,b)=>{
    const x=value(a), y=value(b);
    if (x==null || y==null) return Number(x==null)-Number(y==null);
    return sort.dir*(typeof x==="number" ? x-y : x.localeCompare(y));
  });
  function order(label) {
    setSort({label,dir:sort.label===label ? -sort.dir : columns.includes(label) ? -1 : 1});
  }
  return <section className="space-y-3">
    <div className="flex flex-wrap gap-2">
      {Object.entries({overall:"Overall history",league:"Same league history"}).map(([key,title])=>
        <button key={key} type="button" aria-pressed={scope===key} onClick={()=>setScope(key)}
          className={scope===key?"tracker-primary":"tracker-button"}>{title}</button>)}
    </div>
    <p className="text-sm text-gray-300">Settled bets before each fixture · {scope==="league"?"Same country and league":"All competitions"} ·
      <span className="text-sky-300"> ★ Engine</span> marks the recommended market.
      <span className="text-emerald-300"> Best</span> marks the highest win rate among markets with at least 10 bets.</p>
    <div className="tracker-table">
      <table className="w-full text-sm text-gray-200" aria-label="Team betting records">
        <thead className="bg-white/10"><tr>{["Team","Match",...columns].map(label=>
          <th key={label} scope="col" className="p-3 whitespace-nowrap" aria-sort={label!==sort.label?"none":sort.dir===1?"ascending":"descending"}>
            <button type="button" title={label} onClick={()=>order(label)}>{short[label] || label}{label===sort.label && (sort.dir===1?" ↑":" ↓")}</button>
          </th>)}</tr></thead>
        <tbody className="divide-y divide-white/10">{rows.map(({rec,name,...rest},index)=>
          <tr key={JSON.stringify([rec.sourceRow ?? index,name])}>
            <th scope="row" className="p-3 text-left text-white">{name}
              <span className="block text-xs text-gray-300">{rec.team_category} · {rec.league}</span>
              {!rest.stats.size && <span className="block text-xs text-gray-400">{rest.available?"No settled bets":"History unavailable"}</span>}
            </th>
            <td className="p-3 min-w-48">{rec.match}<span className="block text-xs text-gray-300">
              {(rec.bestBet || rec.primary)?.recommendation?.bet || "—"}</span></td>
            {columns.map(label=><RecordCell key={label} row={rest} label={label}/>)}
          </tr>)}</tbody>
      </table>
    </div>
  </section>;
}
