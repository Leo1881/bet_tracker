import {useMemo, useState} from "react";
import {buildHistoricalMatchHistory} from "../services/historicalMatchService";
import {normalizeFixtureDate} from "../utils/fixtureDate";
import {teamCategory} from "../utils/teamCategory";

const clean = s => String(s ?? "").trim().toLowerCase().replace(/\s+/g," ");
const teamKey = (category,name) => JSON.stringify([category,clean(name)]);
const rates = {
  over15: game=>game.totalGoals >= 2,
  over25: game=>game.totalGoals >= 3,
  over35: game=>game.totalGoals >= 4,
  btts: game=>game.HOME_SCORE > 0 && game.AWAY_SCORE > 0,
};
const columns = {
  match:"Match", league:"League", pick:"Hybrid 10", homeGF:"Home GF", homeGA:"Home GA",
  awayGF:"Away GF", awayGA:"Away GA", combined:"Combined GF",
  over15:"Over 1.5", over25:"Over 2.5", over35:"Over 3.5", btts:"Both score",
};
const filters = {
  "All fixtures":()=>true,
  "Over 1.5 ≥ 80%":r=>r.over15>=0.8,
  "Over 2.5 ≥ 80%":r=>r.over25>=0.8,
  "Both score ≥ 70%":r=>r.btts>=0.7,
  "Combined GF ≥ 3":r=>r.combined>=3,
  "AVOID only":r=>/^avoid\b/i.test(r.pick),
};

export function goalIndex(history) {
  const index = new Map();
  for (const game of buildHistoricalMatchHistory(history).matches) {
    if (!game.TEAM_CATEGORY) continue;
    for (const home of [true,false]) {
      const key = teamKey(game.TEAM_CATEGORY, home ? game.HOME_TEAM : game.AWAY_TEAM);
      if (!index.has(key)) index.set(key,[]);
      index.get(key).push({game,home,gf:home?game.HOME_SCORE:game.AWAY_SCORE,ga:home?game.AWAY_SCORE:game.HOME_SCORE});
    }
  }
  return index;
}

export function goalRow(rec,index,venue,leagueOnly) {
  const date = normalizeFixtureDate(rec.date,rec.betId);
  const category = teamCategory(rec.team_category);
  function sample(name,isHome) {
    const games = (index.get(teamKey(category,name)) || []).filter(({game,home})=>
      date && game.normalizedDate < date && (!venue || home===isHome) &&
      (!leagueOnly || (clean(game.COUNTRY)===clean(rec.country) && clean(game.LEAGUE)===clean(rec.league)))
    );
    const average = field=>games.length ? games.reduce((sum,item)=>sum+item[field],0)/games.length : null;
    return {games:games.map(item=>item.game), gf:average("gf"), ga:average("ga")};
  }
  const home = sample(rec.home_team,true);
  const away = sample(rec.away_team,false);
  const minimum = Math.min(home.games.length,away.games.length);
  // Both indexes point to the same fixture object when the teams previously met.
  const games = minimum ? [...new Set([...home.games,...away.games])] : [];
  const row = {id:rec.sourceRow, match:rec.match, category, league:[rec.country,rec.league].filter(Boolean).join(" · "),
    pick:(rec.primary || rec.bestBet)?.recommendation?.bet || "—",
    homeGF:home.gf,homeGA:home.ga,awayGF:away.gf,awayGA:away.ga,
    homeCount:home.games.length,awayCount:away.games.length,minimum,
    combined:minimum ? home.gf+away.gf : null, total:games.length,hits:{}};
  for (const [key,test] of Object.entries(rates)) {
    row.hits[key]=games.filter(test).length;
    row[key]=games.length ? row.hits[key]/games.length : null;
  }
  return row;
}

function cell(row,key) {
  const value=row[key];
  if (value==null) return "—";
  if (key in rates) return <>{(100*value).toFixed(1)}%
    <span className="block text-xs text-gray-300">{row.hits[key]}/{row.total}</span></>;
  if (key==="match") return <>{value}
    <span className="block text-xs text-gray-300">{row.category} · Home {row.homeCount} · Away {row.awayCount}</span>
    {row.minimum<10 && <span className="text-xs text-amber-300">{row.minimum?"Small sample":"Incomplete history"}</span>}</>;
  return typeof value==="number" ? value.toFixed(2) : value;
}

export default function RecommendationGoals({recommendations=[],history=[]}) {
  const [scope,setScope]=useState("venue");
  const [minimum,setMinimum]=useState("");
  const [filter,setFilter]=useState("All fixtures");
  const [sort,setSort]=useState({key:"combined",dir:-1});
  const index=useMemo(()=>goalIndex(history),[history]);
  const rows=useMemo(()=>recommendations.map(rec=>goalRow(rec,index,scope==="venue",scope!=="overall")),
    [recommendations,index,scope]);
  const visible=rows.filter(row=>row.minimum>=Number(minimum) && filters[filter](row));
  visible.sort((a,b)=>{
    const x=a[sort.key], y=b[sort.key];
    if (x==null || y==null) return Number(x==null)-Number(y==null);
    return sort.dir*(typeof x==="number" ? x-y : x.localeCompare(y));
  });
  function order(key) {
    setSort({key,dir:key===sort.key ? -sort.dir : ["match","league","pick"].includes(key)?1:-1});
  }
  if (!rows.length) return <p>Run “Fetch &amp; Analyze New Bets” to see goal history.</p>;
  return <section className="space-y-3 text-sm text-gray-200">
    <div className="flex flex-wrap items-center gap-3">
      <label>History <select className="tracker-control" value={scope} onChange={e=>setScope(e.target.value)}>
        <option value="venue">Home / away · same league</option>
        <option value="league">Same league · all venues</option>
        <option value="overall">Overall · all competitions</option>
      </select></label>
      <label>Minimum games per team <input type="number" min="0" step="1" placeholder="0" value={minimum}
        className="tracker-control w-24" onChange={e=>setMinimum(e.target.value===""?"":Math.max(0,Math.floor(Number(e.target.value))))}/></label>
      <span role="status">Showing {visible.length} of {rows.length}</span>
    </div>
    <div className="flex flex-wrap gap-2">{Object.keys(filters).map(name=>
      <button type="button" key={name} className={name===filter?"tracker-primary":"tracker-button"}
        aria-pressed={name===filter} onClick={()=>setFilter(name)}>{name}</button>)}</div>
    <p>GF and GA are average goals scored and conceded. Combined GF adds both scoring averages.
      Rates count unique confirmed matches before the fixture date. Small sample means fewer than 10 games for either team.</p>
    {!visible.length ? <p>No fixtures match these filters.</p> :
      <div className="tracker-table">
        <table aria-label="Historical goals" className="w-full text-right tabular-nums">
          <thead className="bg-white/10"><tr>{Object.entries(columns).map(([key,title])=>
            <th scope="col" className="p-3 whitespace-nowrap" key={key} aria-sort={sort.key!==key?"none":sort.dir===1?"ascending":"descending"}>
              <button type="button" onClick={()=>order(key)}>{title}{sort.key===key && (sort.dir===1?" ↑":" ↓")}</button>
            </th>)}</tr></thead>
          <tbody className="divide-y divide-white/10">{visible.map(row=>
            <tr key={row.id ?? row.match} className="hover:bg-white/5">
              <th scope="row" className="p-3 text-left min-w-48">{cell(row,"match")}</th>
              {Object.keys(columns).slice(1).map(key=><td key={key} className={key==="combined"?"p-3 text-teal-300":"p-3"}>{cell(row,key)}</td>)}
            </tr>)}</tbody>
        </table>
      </div>}
  </section>;
}
