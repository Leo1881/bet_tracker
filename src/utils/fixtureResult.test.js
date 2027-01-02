import {sheetHistoryRow} from "./fixtureResult";
import {indexForm} from "../services/teamForm";

const fixture = {DATE:"2026-12-18", COUNTRY:"Germany", LEAGUE:"Cup", HOME_TEAM:"A",
  AWAY_TEAM:"B", HOME_SCORE:"1", AWAY_SCORE:"0", RESULT:""};

test("live goals stay out of history and team form without altering source values", () => {
  expect(sheetHistoryRow(fixture)).toMatchObject({HOME_SCORE:null, AWAY_SCORE:null, RESULT:""});
  expect(fixture.HOME_SCORE).toBe("1");
  expect(indexForm([fixture], "2026-12-19")).toEqual([]);
  const final = {...fixture, RESULT:"Win", HOME_SCORE:0, AWAY_SCORE:0};
  expect(sheetHistoryRow(final)).toEqual(final);
  expect(indexForm([fixture, final], "2026-12-19")[0].games[0].totalGoals).toBe(0);
});

test.each(["", "2x", -1, null])("a result without two valid scores stays pending (%s)", AWAY_SCORE => {
  expect(sheetHistoryRow({...fixture, RESULT:"Win", AWAY_SCORE})).toMatchObject({RESULT:"", HOME_SCORE:null});
});

test.each(["Postponed", "Void", "POSTPONED"])("%s survives import without live goals", RESULT => {
  expect(sheetHistoryRow({...fixture, RESULT})).toMatchObject({RESULT, HOME_SCORE:null, AWAY_SCORE:null});
  expect(indexForm([{...fixture, RESULT}], "2026-12-19")).toEqual([]);
});
