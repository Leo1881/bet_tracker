import {useMemo, useState} from "react";
import {marketKey} from "../services/finalSelectionService";

const columns = {
  rank:"Rank", match:"Fixture", league:"League", pick:"Engine pick", score:"Model score / 100",
  risk:"Risk", games:"History", success:"Historical success", user:"Your pick",
  status:"Comparison", userOdds:"Your pick odds", odds:"Engine pick odds",
};
const risks = ["Low","Medium","High"];
const colors = {Low:"text-green-300",Medium:"text-amber-300",High:"text-red-300"};
const price = value => Number.isFinite(Number(value)) && Number(value)>1 ? Number(value) : null;

function selectionOdds(rec) {
  const selection = rec.proposedSelection;
  if (!/^(straight )?win$/i.test(String(selection?.BET_TYPE ?? "").trim())) return null;
  const side = String(selection.BET_SELECTION ?? "").trim().toLowerCase();
  if (["home win","home","1"].includes(side)) return price(rec.winOdds?.[0]);
  if (["away win","away","2"].includes(side)) return price(rec.winOdds?.[1]);
  return null;
}

function rankedRows(recommendations) {
  const rows = [];
  for (const rec of recommendations) {
    const card = rec.bestBet || rec.primary;
    const r = card?.recommendation;
    const pick = String(r?.bet ?? "").trim();
    if (!pick || /^(avoid|no clear)/i.test(pick)) continue;
    const key = card.marketKey || marketKey(card,{HOME_TEAM:rec.home_team,AWAY_TEAM:rec.away_team});
    const games = r.totalBets ?? r.totalGames ?? r.total;
    const hits = r.hits ?? r.unbeaten;
    const success = games>0 && Number.isFinite(hits) ? 100*hits/games :
      r.historicalSuccessRate ?? r.successRate ?? r.winRate;
    const score = r.confidence ?? r.modelScore ?? rec.confidence;
    const verdict = rec.proposedBetVerdict;
    const user = rec.proposedBetLabel || rec.proposedSelection?.BET_SELECTION;
    rows.push({
      match:rec.match, date:rec.date, category:rec.team_category,
      league:[rec.country,rec.league].filter(Boolean).join(" · "),
      market:key==="SW"?"Straight Win":key?.startsWith("Over ")?"Over":key,
      pick, score:Number.isFinite(score)?score:null, risk:card.riskLevel,
      games, success:games>0 && Number.isFinite(success)?success:null, user,
      status:user ? verdict?.category || (verdict?.agrees==null?null:verdict.agrees?"Agree":"Different") : null,
      userOdds:selectionOdds(rec), odds:price(card.actualMarketOdds),
    });
  }
  return rows.sort((a,b)=>(b.score??-1)-(a.score??-1)).map((row,i)=>({...row,rank:i+1}));
}

function display(row,key) {
  const value=row[key];
  if (value==null || value==="") return "—";
  switch (key) {
    case "rank": return <>{["🥇","🥈","🥉"][value-1]} {value}</>;
    case "match": return <>{value}<div className="text-xs text-gray-300">{[row.date,row.category].filter(Boolean).join(" · ")}</div></>;
    case "score": return value.toFixed(1);
    case "risk": return <span className={colors[value]}>{value}</span>;
    case "games": return <>{value}{value<20 && <div className="text-xs text-amber-300">{value?"Small sample":"No history"}</div>}</>;
    case "success": return <span className={value===100?"rounded bg-green-500/20 px-1 font-bold text-green-300":""}>{value.toFixed(1)}%</span>;
    case "status": return <span className={value==="Agree"?"text-green-300":"text-amber-300"}>{value}</span>;
    default: return value;
  }
}

function Filter({title,options,value,onChange}) {
  return <label>{title} <select className="tracker-control" value={value} onChange={e=>onChange(e.target.value)}>
    <option value="">All</option>
    {options.map(option=><option key={option}>{option}</option>)}
  </select></label>;
}

export default function TopRecommendations({recommendations=[]}) {
  const rows=useMemo(()=>rankedRows(recommendations),[recommendations]);
  const [only,setOnly]=useState(true);
  const [pin,setPin]=useState(true);
  const [score,setScore]=useState("");
  const [risk,setRisk]=useState("");
  const [market,setMarket]=useState("");
  const [games,setGames]=useState("");
  const [sort,setSort]=useState({key:"score",dir:-1});
  const visible=rows.filter(row=>(!only || row.rank<=22) && (!score || row.score>=Number(score)) &&
    (!risk || row.risk===risk) && (!market || row.market===market) && (!Number(games) || row.games>=Number(games)));
  visible.sort((a,b)=>{
    if (pin && (a.rank<=22)!==(b.rank<=22)) return a.rank-b.rank;
    const x=a[sort.key], y=b[sort.key];
    if (x==null || y==null) return Number(x==null)-Number(y==null);
    const diff=sort.key==="risk"?risks.indexOf(x)-risks.indexOf(y):
      typeof x==="number"?x-y:String(x).localeCompare(String(y));
    return diff*sort.dir || a.rank-b.rank;
  });
  function order(key) {
    const initial=["score","success","games","odds","userOdds"].includes(key)?-1:1;
    setSort({key,dir:key===sort.key?-sort.dir:initial});
  }
  return <section className="space-y-3 text-sm text-gray-200">
    <div className="flex flex-wrap items-center gap-3">
      <label><input type="checkbox" checked={only} onChange={e=>setOnly(e.target.checked)}/> Top 22 only</label>
      {!only && <label><input type="checkbox" checked={pin} onChange={e=>setPin(e.target.checked)}/> Pin Top 22</label>}
      <Filter title="Minimum score" options={[70,75,80,85,90]} value={score} onChange={setScore}/>
      <Filter title="Risk level" options={risks} value={risk} onChange={setRisk}/>
      <Filter title="Market" options={["Straight Win","1X","X2","12","Over"]} value={market} onChange={setMarket}/>
      <label>Minimum games <input type="number" min="0" step="1" placeholder="0" className="tracker-control w-24"
        value={games} onChange={e=>setGames(e.target.value===""?"":Math.max(0,Math.floor(Number(e.target.value))))}/></label>
      <span role="status">Showing {visible.length} of {rows.length} recommendations</span>
    </div>
    <p>Ranks follow Best Bet score, falling back to Primary. Scores use a 100-point scale. Ticket eligibility is separate.
      {" "}History counts past games for the pick. Fewer than 20 is a small sample. A dash means unavailable.</p>
    {!visible.length ? <p>{rows.length?"No picks match these filters.":recommendations.length?"No recommendations to rank.":"Run Fetch & Analyze New Bets to load fixtures."}</p> :
      <div className="tracker-table overflow-x-auto">
        <table aria-label="Top recommendations" className="w-full text-left tabular-nums">
          <thead className="bg-white/10"><tr>{Object.entries(columns).map(([key,title])=>
            <th key={key} scope="col" className="p-3 whitespace-nowrap"
              aria-sort={sort.key!==key?"none":sort.dir===1?"ascending":"descending"}>
              <button type="button" onClick={()=>order(key)}>{title}{sort.key===key && (sort.dir===1?" ↑":" ↓")}</button>
            </th>)}</tr></thead>
          <tbody className="divide-y divide-white/10">{visible.map(row=>
            <tr key={row.rank} className={row.rank<=22?"bg-green-500/10 hover:bg-green-500/20":"hover:bg-white/5"}>
              {Object.keys(columns).map(key=><td key={key} className="p-3">{display(row,key)}</td>)}
            </tr>)}</tbody>
        </table>
      </div>}
  </section>;
}
