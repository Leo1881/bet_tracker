import {useMemo, useState} from "react";
import {cell, goalIndex, goalRow} from "./RecommendationGoals";

const columns = {
  team:"Team", league:"League", side:"Venue", games:"Games", gf:"Avg scored", ga:"Avg conceded",
  scored:"Scored 1+", twice:"Scored 2+", three:"Scored 3+", recent:"Last five",
  opponent:"Opponent", opponentGA:"Opponent avg conceded",
};

function display(row,key) {
  if (key==="team") return <>{row.team}<span className="block text-xs text-gray-300">{row.category}</span></>;
  if (key==="recent") return row.recent.join(" · ");
  if (key==="opponentGA") return <>{cell(row,key)}
    <span className="block text-xs text-gray-300">{row.opponentGames} games</span></>;
  return cell(row,key);
}

export default function HighScoringTeams({recommendations=[],history=[]}) {
  const [scope,setScope] = useState("venue");
  const [minimum,setMinimum] = useState(5);
  const [threshold,setThreshold] = useState(2);
  const [sort,setSort] = useState({key:"gf",dir:-1});
  const index = useMemo(()=>goalIndex(history),[history]);
  const rows = useMemo(()=>recommendations.flatMap((rec,i)=>{
    const {teams} = goalRow(rec,index,scope==="venue",scope!=="overall",true);
    return teams.map((team,j)=>({
      ...team, id:i+"-"+j, opponentGA:teams[1-j].ga, opponentGames:teams[1-j].games,
    }));
  }),[recommendations,index,scope]);

  function order(key) {
    const initial = ["team","league","side","opponent"].includes(key) ? 1 : -1;
    setSort({key,dir:sort.key===key ? -sort.dir : initial});
  }
  const visible = rows.filter(row=>row.games>=minimum && row.gf>=threshold);
  visible.sort((a,b)=>{
    const x=a[sort.key], y=b[sort.key];
    if (x==null || y==null) return Number(x==null)-Number(y==null);
    if (sort.key==="recent") {
      for (let i=0; i<5; i++) {
        if (x[i]!==y[i]) return sort.dir*((x[i]??-1)-(y[i]??-1));
      }
      return 0;
    }
    return sort.dir*(typeof x==="number" ? x-y : x.localeCompare(y)) || b.games-a.games;
  });

  if (!rows.length) return <p>Run “Fetch &amp; Analyze New Bets” to load your teams.</p>;
  return <section className="space-y-3 text-sm text-gray-200">
    <div className="flex flex-wrap items-center gap-3">
      <label>History <select className="tracker-control" value={scope} onChange={e=>setScope(e.target.value)}>
        <option value="venue">Home / away · same league</option>
        <option value="league">Same league · all venues</option>
        <option value="overall">Overall · all competitions</option>
      </select></label>
      <label>Average goals scored <select className="tracker-control" value={threshold} onChange={e=>setThreshold(Number(e.target.value))}>
        {[2,2.5,3,3.5,4].map(n=><option value={n} key={n}>{n}+</option>)}
      </select></label>
      <label>Minimum games <input className="tracker-control w-24" type="number" min="1" step="1"
        value={minimum} onChange={e=>setMinimum(e.target.value===""?"":Math.max(1,Math.floor(Number(e.target.value))))}/></label>
      <span role="status">Showing {visible.length} of {rows.length}</span>
    </div>
    <p>Only confirmed matches before each fixture count. Last five shows goals scored, newest first.</p>
    {!visible.length ? <p>No teams match these filters. Try fewer games or a wider history.</p> :
      <div className="tracker-table overflow-x-auto">
        <table aria-label="High scoring teams" className="w-full text-right tabular-nums">
          <thead className="bg-white/10"><tr>{Object.entries(columns).map(([key,title])=>
            <th key={key} scope="col" className="p-3 whitespace-nowrap"
              aria-sort={sort.key!==key?"none":sort.dir===1?"ascending":"descending"}>
              <button type="button" onClick={()=>order(key)}>{title}{sort.key===key && (sort.dir===1?" ↑":" ↓")}</button>
            </th>)}</tr></thead>
          <tbody className="divide-y divide-white/10">{visible.map(row=>
            <tr key={row.id} className="hover:bg-white/5">
              <th scope="row" className="p-3 text-left">{display(row,"team")}</th>
              {Object.keys(columns).slice(1).map(key=>
                <td key={key} className="p-3 whitespace-nowrap">{display(row,key)}</td>)}
            </tr>)}</tbody>
        </table>
      </div>}
  </section>;
}
