import {marketVenues} from "../services/topTeamsReportService";
import {normalizeFixtureDate} from "../utils/fixtureDate";
import {teamCategory} from "../utils/teamCategory";

const normalize = name => String(name ?? "").trim().replace(/\s+/g," ").toLowerCase();
const key = (category,name) => category+"|"+normalize(name);
const marketNames = {SW:"Straight Win", "1X":"Double Chance", X2:"Double Chance", 12:"Double Chance 12"};

export function indexBettingHistory(selections) {
  const index = new Map();
  for (const item of selections) {
    const {row,date,outcome,family,selection} = item;
    const category = teamCategory(row?.TEAM_CATEGORY);
    if (!category || !date || !["win","loss"].includes(outcome)) continue;
    const market = family==="Over/Under" ? selection : selection==="12" ? marketNames[12] : family;
    const names = marketVenues(item).map(side=>row[side==="home"?"HOME_TEAM":"AWAY_TEAM"]).filter(Boolean);
    // Only attribute shared markets to the team recorded on the bet.
    const included = names.find(name=>normalize(name)===normalize(row.TEAM_INCLUDED));
    if (!included && names.length !== 1) continue;
    for (const name of included ? [included] : names) {
      const id = key(category,name);
      if (!index.has(id)) index.set(id,[]);
      index.get(id).push({market,date,outcome,country:item.country,league:item.league});
    }
  }
  return index;
}

function summarize(items,market) {
  const groups = new Map();
  if (market) groups.set(market,{wins:0,losses:0});
  for (const item of items) {
    if (!groups.has(item.market)) groups.set(item.market,{wins:0,losses:0});
    groups.get(item.market)[item.outcome==="win"?"wins":"losses"]++;
  }
  return [...groups].map(([label,{wins,losses}])=>{
    const bets = wins+losses;
    return {label,wins,losses,bets,rate:bets ? (100*wins/bets).toFixed(1)+"%" : "—"};
  });
}

function Records({title,rows,market}) {
  return <details>
    <summary>{title}</summary>
    {!rows.some(r=>r.bets) ? <p>No settled bets in this view.</p> :
      <div className="overflow-x-auto">
        <table aria-label={title}>
          <thead><tr>{["Bet type","Bets","Wins","Losses","Win rate"].map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead>
          <tbody>{rows.map(r=><tr key={r.label} data-recommended={r.label===market}>
            <th scope="row">{r.label===market && "★ "}{r.label}
              {r.bets>0 && r.bets<10 && <small>Small sample</small>}</th>
            <td>{r.bets}</td><td>{r.wins}</td><td>{r.losses}</td><td>{r.rate}</td>
          </tr>)}</tbody>
        </table>
        <p>Small sample means fewer than 10 settled bets.</p>
      </div>}
  </details>;
}

export function recordsForFixture(rec,card,history) {
  const category = teamCategory(rec.team_category);
  const date = normalizeFixtureDate(rec.date,rec.betId);
  const code = card?.marketKey;
  const market = marketNames[code] || (/^(Over|Under) /.test(code) ? code : null);
  const selected = code==="SW" ? card.teamForBet || card.recommendation.bet :
    code==="1X" ? rec.home_team : code==="X2" ? rec.away_team : null;
  const teams = [rec.home_team,rec.away_team];
  const included = teams.find(name=>name && normalize(name)===normalize(rec.proposedSelection?.TEAM_INCLUDED));
  const focus = included || selected;
  const names = focus ? [focus] : teams;
  const available = Boolean(category && date);
  const records = names.map(name=>{
    const items = available ? (history.get(key(category,name)) || []).filter(i=>i.date<date) : [];
    const sameLeague = items.filter(i=>i.country && i.league && i.country===normalize(rec.country) && i.league===normalize(rec.league));
    return {name,market,overall:summarize(items,market), league:summarize(sameLeague,market)};
  });
  return {category,available,records};
}

export default function CardBettingHistory({rec,card,history}) {
  const {category,available,records} = recordsForFixture(rec,card,history);
  if (!available) return <div className="bet-history">Betting history unavailable without a fixture date and team category.</div>;
  return <section className="bet-history">
    <b>Your betting history · {category}</b>
    {records.map(({name,market,overall,league})=>{
      const top = overall[0];
      return <div key={name} className="bet-history-team">
        <strong>{name}</strong>
        {market && <div className="bet-history-summary">{market} · {top.bets ?
          <>{top.wins}W / {top.losses}L · {top.rate}{top.bets<10 && <small>Small sample</small>}</> :
          "No settled bets"}</div>}
        {overall.some(r=>r.bets) ? <>
          <Records title="Overall history" rows={overall} market={market}/>
          <Records title="Same league history" rows={league} market={market}/>
        </> : !market && <p>No settled bets.</p>}
      </div>;
    })}
  </section>;
}
