import { assessStandings } from "./standingsService";
const base = { TOTAL_TEAMS_IN_LEAGUE:10, HOME_TEAM_POSITION_NUMBER:2, AWAY_TEAM_POSITION_NUMBER:7, HOME_TEAM_GAMES_PLAYED:10, AWAY_TEAM_GAMES_PLAYED:10, HOME_TEAM_POINTS_FROM_TOP:2, AWAY_TEAM_POINTS_FROM_TOP:12, HOME_TEAM_POINTS_FROM_BOTTOM:15, AWAY_TEAM_POINTS_FROM_BOTTOM:5 };
test("strong consistent mature table",()=>expect(assessStandings(base).favored).toBe("home"));
test("relative league size matters",()=>expect(assessStandings({...base,TOTAL_TEAMS_IN_LEAGUE:24}).strong).toBe(false));
test("inconsistent gaps are neutral",()=>expect(assessStandings({...base,AWAY_TEAM_POINTS_FROM_BOTTOM:6}).strong).toBe(false));
test("missing positions are neutral",()=>expect(assessStandings({...base,AWAY_TEAM_POSITION_NUMBER:""}).strong).toBe(false));
test("early season reduces evidence",()=>expect(assessStandings({...base,HOME_TEAM_GAMES_PLAYED:3,AWAY_TEAM_GAMES_PLAYED:3}).strong).toBe(false));
test("unequal games played are neutral",()=>expect(assessStandings({...base,AWAY_TEAM_GAMES_PLAYED:9}).strong).toBe(false));
test("small points gap is neutral",()=>expect(assessStandings({...base,AWAY_TEAM_POINTS_FROM_TOP:3,AWAY_TEAM_POINTS_FROM_BOTTOM:14}).strong).toBe(false));
