const norm=v=>String(v??"").trim().toLowerCase().replace(/\s+/g," ");
export const preferredTeamSample=7;
export function teamEvidence(matches,team,country,league,min=3,venue=null){
 const name=norm(team);
 const all=name?matches.filter(m=>norm(m.HOME_TEAM)===name||norm(m.AWAY_TEAM)===name):[];
 const exact=all.filter(m=>norm(m.COUNTRY)===norm(country)&&norm(m.LEAGUE)===norm(league));
 const preferred=venue?exact.filter(m=>norm(venue==="home"?m.HOME_TEAM:m.AWAY_TEAM)===name):[];
 const domestic=all.filter(m=>norm(m.COUNTRY)===norm(country));
 if(venue&&preferred.length>=min)return {rows:preferred,source:"competition venue",fallback:false};
 if(exact.length>=min)return {rows:exact,source:"competition",fallback:false};
 if(domestic.length>=min)return {rows:domestic,source:"same country cross-competition",fallback:true};
 if(exact.length && all.length===exact.length)return {rows:exact,source:"competition",fallback:false};
 return {rows:all,source:all.length>exact.length?"cross-competition":"limited competition",fallback:all.length>exact.length};
}
export function fixtureEvidence(matches,bet,min=7){
 const home=teamEvidence(matches,bet.HOME_TEAM,bet.COUNTRY,bet.LEAGUE,min);
 const away=teamEvidence(matches,bet.AWAY_TEAM,bet.COUNTRY,bet.LEAGUE,min);
 const chosen=new Set([...home.rows,...away.rows]);
 return {home,away,combined:matches.filter(m=>chosen.has(m)),fallback:home.fallback||away.fallback};
}

export function fixtureCoverage(home, away) {
  const awayFixtures = new Set(away);
  const shared = home.filter(match => awayFixtures.has(match)).length;
  return {
    home: home.length, away: away.length, shared,
    unique: home.length + away.length - shared,
    homeOnly: home.length - shared, awayOnly: away.length - shared,
    oneSided: Boolean(home.length) !== Boolean(away.length),
  };
}
