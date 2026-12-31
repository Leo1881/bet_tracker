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
const fixtureColumns = {
  match:"Match", league:"League", homeGF:"Home GF", homeGA:"Home GA",
  awayGF:"Away GF", awayGA:"Away GA", combined:"Combined GF",
  over15:"Over 1.5", over25:"Over 2.5", over35:"Over 3.5", btts:"Both score",
};
const teamColumns = {
  team:"Team", games:"Games", gf:"Avg scored", ga:"Avg conceded",
  scored:"Scored 1+", twice:"Scored 2+", three:"Scored 3+", cleanSheet:"Clean sheets",
  over15:"Over 1.5", over25:"Over 2.5", over35:"Over 3.5", btts:"Both score",
};
const filters = {
  "All fixtures":()=>true,
  "Over 1.5 ≥ 80%":r=>r.over15>=0.8,
  "Over 2.5 ≥ 80%":r=>r.over25>=0.8,
  "Both score ≥ 70%":r=>r.btts>=0.7,
  "Combined GF ≥ 3":r=>r.combined>=3,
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

export function goalRow(rec,index,venue,leagueOnly,includeRecent=false) {
  const date = normalizeFixtureDate(rec.date,rec.betId);
  const category = teamCategory(rec.team_category);
  function sample(name,isHome) {
    const games = (index.get(teamKey(category,name)) || []).filter(({game,home})=>
      date && game.normalizedDate < date && (!venue || home===isHome) &&
      (!leagueOnly || (clean(game.COUNTRY)===clean(rec.country) && clean(game.LEAGUE)===clean(rec.league)))
    );
    const average = field=>games.length ? games.reduce((sum,item)=>sum+item[field],0)/games.length : null;
    const stats = {team:name, opponent:isHome?rec.away_team:rec.home_team, side:isHome?"Home":"Away", match:rec.match, category,
      league:[rec.country,rec.league].filter(Boolean).join(" · "), id:(rec.sourceRow ?? rec.match)+(isHome?"H":"A"),
      total:games.length, games:games.length, minimum:games.length, hits:{}, gf:average("gf"), ga:average("ga")};
    if (includeRecent) {
      stats.recent = games.slice().sort((a,b)=>b.game.normalizedDate.localeCompare(a.game.normalizedDate))
        .slice(0,5).map(item=>item.gf);
    }
    const checks = {scored:r=>r.gf>=1, twice:r=>r.gf>=2, three:r=>r.gf>=3, cleanSheet:r=>r.ga===0};
    for (const [key,test] of Object.entries({...checks,...rates})) {
      stats.hits[key]=games.filter(item=>test(key in rates ? item.game : item)).length;
      stats[key]=games.length ? stats.hits[key]/games.length : null;
    }
    return {games:games.map(item=>item.game), gf:stats.gf, ga:stats.ga, stats};
  }
  const home = sample(rec.home_team,true);
  const away = sample(rec.away_team,false);
  const minimum = Math.min(home.games.length,away.games.length);
  // Both indexes point to the same fixture object when the teams previously met.
  const games = minimum ? [...new Set([...home.games,...away.games])] : [];
  const row = {teams:[home.stats,away.stats],id:rec.sourceRow, match:rec.match, category, league:[rec.country,rec.league].filter(Boolean).join(" · "),
    homeGF:home.gf,homeGA:home.ga,awayGF:away.gf,awayGA:away.ga,
    homeCount:home.games.length,awayCount:away.games.length,minimum,
    combined:minimum ? home.gf+away.gf : null, total:games.length,hits:{}};
  for (const [key,test] of Object.entries(rates)) {
    row.hits[key]=games.filter(test).length;
    row[key]=games.length ? row.hits[key]/games.length : null;
  }
  return row;
}

export function cell(row,key) {
  const value=row[key];
  if (value==null) return "—";
  if (key==="team") return <>{value}
    <span className="block text-xs text-gray-300">{row.side} vs {row.opponent} · {row.category} · {row.league}</span>
    {row.total<10 && <span className="text-xs text-amber-300">{row.total?"Small sample":"No history"}</span>}</>;
  if (key==="games") return value;
  if (key in row.hits) return <><span className={value===1 ? "rounded bg-green-500/20 px-1 font-bold text-green-300" : undefined}>{(100*value).toFixed(1)}%</span>
    <span className="block text-xs text-gray-300">{row.hits[key]}/{row.total}</span></>;
  if (key==="match") return <>{value}
    <span className="block text-xs text-gray-300">{row.category} · Home {row.homeCount} · Away {row.awayCount}</span>
    {row.minimum<10 && <span className="text-xs text-amber-300">{row.minimum?"Small sample":"Incomplete history"}</span>}</>;
  return typeof value==="number" ? value.toFixed(2) : value;
}

export default function RecommendationGoals({recommendations=[],history=[]}) {
  const [teams,setTeams]=useState(true);
  const columns=teams ? teamColumns : fixtureColumns;
  const [scope,setScope]=useState("venue");
  const [minimum,setMinimum]=useState("");
  const [filter,setFilter]=useState("All fixtures");
  const [sort,setSort]=useState({key:"gf",dir:-1});
  const index=useMemo(()=>goalIndex(history),[history]);
  const fixtures=useMemo(()=>recommendations.map(rec=>goalRow(rec,index,scope==="venue",scope!=="overall")),
    [recommendations,index,scope]);
  const rows=teams ? fixtures.flatMap(row=>row.teams) : fixtures;
  const visible=rows.filter(row=>row.minimum>=Number(minimum) && filters[filter](row));
  visible.sort((a,b)=>{
    const x=a[sort.key], y=b[sort.key];
    if (x==null || y==null) return Number(x==null)-Number(y==null);
    return sort.dir*(typeof x==="number" ? x-y : x.localeCompare(y));
  });
  function order(key) {
    setSort({key,dir:key===sort.key ? -sort.dir : ["match","league","team"].includes(key)?1:-1});
  }
  if (!rows.length) return <p>Run “Fetch &amp; Analyze New Bets” to see goal history.</p>;
  return <section className="space-y-3 text-sm text-gray-200">
    <div className="flex flex-wrap items-center gap-3">
      {["Teams","Fixtures"].map(view=><button type="button" key={view}
        className={teams===(view==="Teams")?"tracker-primary":"tracker-button"}
        aria-pressed={teams===(view==="Teams")} onClick={()=>{
          setTeams(view==="Teams");
          setFilter("All fixtures");
          setSort({key:view==="Teams"?"gf":"combined",dir:-1});
        }}>{view}</button>)}
      <label>History <select className="tracker-control" value={scope} onChange={e=>setScope(e.target.value)}>
        <option value="venue">Home / away · same league</option>
        <option value="league">Same league · all venues</option>
        <option value="overall">Overall · all competitions</option>
      </select></label>
      <label>Minimum games per team <input type="number" min="0" step="1" placeholder="0" value={minimum}
        className="tracker-control w-24" onChange={e=>setMinimum(e.target.value===""?"":Math.max(0,Math.floor(Number(e.target.value))))}/></label>
      <span role="status">Showing {visible.length} of {rows.length}</span>
    </div>
    <div className="flex flex-wrap gap-2">{Object.keys(filters).filter(name=>!teams || name!=="Combined GF ≥ 3").map(name=>
      <button type="button" key={name} className={name===filter?"tracker-primary":"tracker-button"}
        aria-pressed={name===filter} onClick={()=>setFilter(name)}>{teams && name==="All fixtures"?"All teams":name}</button>)}</div>
    <p>{teams ? "Scored 1+, 2+ and 3+ count goals by that team alone. Over counts goals by both sides." : "GF and GA are average goals scored and conceded. Combined GF adds both scoring averages."}
      {" "}Rates count unique confirmed matches before the fixture date. Small sample means fewer than 10 games per team.</p>
    {!visible.length ? <p>No {teams?"teams":"fixtures"} match these filters.</p> :
      <div className="tracker-table">
        <table aria-label="Historical goals" className="w-full text-right tabular-nums">
          <thead className="bg-white/10"><tr>{Object.entries(columns).map(([key,title])=>
            <th scope="col" className="p-3 whitespace-nowrap" key={key} aria-sort={sort.key!==key?"none":sort.dir===1?"ascending":"descending"}>
              <button type="button" onClick={()=>order(key)}>{title}{sort.key===key && (sort.dir===1?" ↑":" ↓")}</button>
            </th>)}</tr></thead>
          <tbody className="divide-y divide-white/10">{visible.map(row=>
            <tr key={row.id ?? row.match} className="hover:bg-white/5">
              <th scope="row" className="p-3 text-left min-w-48">{cell(row,teams?"team":"match")}</th>
              {Object.keys(columns).slice(1).map(key=><td key={key} className={key==="combined"?"p-3 text-teal-300":"p-3"}>{cell(row,key)}</td>)}
            </tr>)}</tbody>
        </table>
      </div>}
  </section>;
}
