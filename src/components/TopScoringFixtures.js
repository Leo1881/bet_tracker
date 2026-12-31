import {useMemo, useState} from "react";
import {goalIndex, goalRow, cell} from "./RecommendationGoals";

const columns = {
  rank:"Rank", match:"Fixture", combined:"Combined avg", homeGF:"Home avg", awayGF:"Away avg",
  over15:"Over 1.5", over25:"Over 2.5", over35:"Over 3.5", btts:"BTTS",
  homeGA:"Home conceded", awayGA:"Away conceded", league:"League",
};

function Threshold({label, values, suffix, value, set}) {
  return <label>{label} <select className="tracker-control" value={value}
    onChange={e=>set(Number(e.target.value))}>
    <option value={0}>Any</option>
    {values.map(n=><option key={n} value={n}>{n}{suffix}</option>)}
  </select></label>;
}

function metric(row,key) {
  if (key==="rank") return row.rank;
  if (key==="match") return <>{cell(row,key)}
    <div className="text-xs text-gray-300">{row.date}</div></>;
  if (key==="homeGF" || key==="awayGF") {
    const team=row.teams[key==="homeGF"?0:1];
    return <>{cell(row,key)}<div className="text-xs text-gray-300">{team.recent.join(" · ")}</div></>;
  }
  return cell(row,key);
}

export default function TopScoringFixtures({fixtures=[],history=[]}) {
  const [scope,setScope]=useState("venue");
  const [minimum,setMinimum]=useState(5);
  const [combined,setCombined]=useState(0);
  const [over15,setOver15]=useState(0);
  const [over25,setOver25]=useState(0);
  const [ranking,setRanking]=useState("combined");
  const [only,setOnly]=useState(true);
  const [pin,setPin]=useState(true);
  const [sort,setSort]=useState({key:"rank",dir:1});
  const index=useMemo(()=>goalIndex(history),[history]);
  const rows=useMemo(()=>fixtures.map(rec=>({
    ...goalRow(rec,index,scope==="venue",scope!=="overall",true), date:rec.date,
  })),[fixtures,index,scope]);

  const ranked=rows.filter(r=>r.minimum>=Math.max(1,minimum) && r.combined>=combined &&
    r.over15>=over15/100 && r.over25>=over25/100)
    .sort((a,b)=>b[ranking]-a[ranking] || b.total-a.total || b.combined-a.combined)
    .map((row,i)=>({...row,rank:i+1}));
  const visible=only?ranked.slice(0,22):ranked;
  visible.sort((a,b)=>{
    if (pin && (a.rank<=22)!==(b.rank<=22)) return a.rank-b.rank;
    const x=a[sort.key], y=b[sort.key];
    return sort.dir*(typeof x==="number"?x-y:String(x).localeCompare(String(y)));
  });
  function order(key) {
    const dir=["rank","match","league"].includes(key)?1:-1;
    setSort({key,dir:sort.key===key?-sort.dir:dir});
  }

  if (!rows.length) return <p>Run “Fetch &amp; Analyze New Bets” to load fixtures.</p>;
  return <section className="space-y-3 text-sm text-gray-200">
    <div className="flex flex-wrap items-center gap-3">
      <label>Rank by <select className="tracker-control" value={ranking}
        onChange={e=>{setRanking(e.target.value); setSort({key:"rank",dir:1});}}>
        <option value="combined">Combined scoring average</option>
        <option value="over15">Over 1.5 consistency</option>
        <option value="over25">Over 2.5 consistency</option>
      </select></label>
      <label>History <select className="tracker-control" value={scope} onChange={e=>setScope(e.target.value)}>
        <option value="venue">Home / away · same league</option>
        <option value="league">Same league · all venues</option>
        <option value="overall">Overall · all competitions</option>
      </select></label>
      <label>Minimum games per team <input type="number" min="1" step="1" placeholder="1"
        className="tracker-control w-20" value={minimum}
        onChange={e=>setMinimum(e.target.value===""?"":Math.max(1,Math.floor(Number(e.target.value))))}/></label>
    </div>
    <div className="flex flex-wrap items-center gap-3">
      <Threshold label="Minimum combined" values={[2,2.5,3,3.5,4]} suffix="+" value={combined} set={setCombined}/>
      <Threshold label="Minimum Over 1.5" values={[70,80,90,100]} suffix="%" value={over15} set={setOver15}/>
      <Threshold label="Minimum Over 2.5" values={[70,80,90,100]} suffix="%" value={over25} set={setOver25}/>
      <label><input type="checkbox" checked={only} onChange={e=>setOnly(e.target.checked)}/> Top 22 only</label>
      {!only && <label><input type="checkbox" checked={pin} onChange={e=>setPin(e.target.checked)}/> Pin Top 22</label>}
      <span role="status">Showing {visible.length} of {ranked.length} qualifying fixtures</span>
    </div>
    <p>Combined adds both teams’ scoring averages. Below each average are the last five goals scored per game, newest first.
      {" "}Over and both teams to score (BTTS) rates count each confirmed prior match once. Small sample means either team has fewer than 10 games.</p>
    {!visible.length ? <p>No qualifying fixtures. Both teams need history. Try fewer games or a wider history.</p> :
      <div className="tracker-table overflow-x-auto">
        <table aria-label="Top scoring fixtures" className="w-full text-right tabular-nums">
          <thead className="bg-white/10"><tr>{Object.entries(columns).map(([key,title])=>
            <th key={key} scope="col" className="p-3 whitespace-nowrap"
              aria-sort={sort.key!==key?"none":sort.dir===1?"ascending":"descending"}>
              <button type="button" onClick={()=>order(key)}>{title}{sort.key===key && (sort.dir===1?" ↑":" ↓")}</button>
            </th>)}</tr></thead>
          <tbody className="divide-y divide-white/10">{visible.map(row=>
            <tr key={row.rank} className={row.rank<=22?"bg-green-500/10 hover:bg-green-500/20":"hover:bg-white/5"}>
              {Object.keys(columns).map(key=><td key={key} className={key==="match"?"p-3 min-w-52 text-left":"p-3 whitespace-nowrap"}>
                {metric(row,key)}</td>)}
            </tr>)}</tbody>
        </table>
      </div>}
  </section>;
}
