import { assessOpponentStrength } from "./opponentStrengthService";
const base={TOTAL_TEAMS_IN_LEAGUE:10,HOME_TEAM_POSITION_NUMBER:2,AWAY_TEAM_POSITION_NUMBER:9,HOME_TEAM_GAMES_PLAYED:10,AWAY_TEAM_GAMES_PLAYED:10,HOME_TEAM_POINTS_FROM_TOP:2,AWAY_TEAM_POINTS_FROM_TOP:22,HOME_TEAM_POINTS_FROM_BOTTOM:22,AWAY_TEAM_POINTS_FROM_BOTTOM:2};
test("missing evidence neutral",()=>expect(assessOpponentStrength({},"home").multiplier).toBe(1));
test("strong opponent reduces score",()=>expect(assessOpponentStrength(base,"home").multiplier).toBeLessThan(1));
test("weak opponent increases score",()=>expect(assessOpponentStrength(base,"away").multiplier).toBeGreaterThan(1));
test("early season attenuates rank",()=>expect(assessOpponentStrength({...base,HOME_TEAM_GAMES_PLAYED:2},"home").multiplier).toBeGreaterThan(assessOpponentStrength(base,"home").multiplier));
test("recent wins matter more than old wins",()=>expect(assessOpponentStrength({},"home",{sequence:["W","W","W","L","L"]}).multiplier).toBeLessThan(assessOpponentStrength({},"home",{sequence:["L","L","W","W","W"]}).multiplier));
test("insufficient form neutral",()=>expect(assessOpponentStrength({},"home",{sequence:["W","","W"]}).multiplier).toBe(1));
test("bounded adjustments",()=>{expect(assessOpponentStrength(base,"home",{sequence:["W","W","W"]}).multiplier).toBeGreaterThanOrEqual(0.85);expect(assessOpponentStrength(base,"away",{sequence:["L","L","L"]}).multiplier).toBeLessThanOrEqual(1.15);});
