import {standingsIssue, validateSnapshot} from "./sheet3Snapshot";

const input = {
  BET_ID: "2026/12/13 - 650", DATE: "20-Dec", COUNTRY: "Spain", LEAGUE: "LaLiga",
  HOME_TEAM: "Deportivo", AWAY_TEAM: "Real Madrid", TOTAL_TEAMS_IN_LEAGUE: "20",
  HOME_TEAM_POSITION_NUMBER: "11", HOME_TEAM_POINTS_FROM_TOP: "29", HOME_TEAM_POINTS_FROM_BOTTOM: "14",
  AWAY_TEAM_POSITION_NUMBER: "2", AWAY_TEAM_POINTS_FROM_TOP: "11", AWAY_TEAM_POINTS_FROM_BOTTOM: "32",
};

test("equal standings spreads and complete cup placeholders are valid", () => {
  expect(standingsIssue(input)).toBeNull();
  expect(standingsIssue(Object.fromEntries(Object.keys(input).map(key => [key, "Cup"])))).toBeNull();
});

test.each([
  {HOME_TEAM_POINTS_FROM_BOTTOM: "6"},
  {HOME_TEAM_POSITION_NUMBER: "21"},
  {HOME_TEAM_POSITION_NUMBER: "20"},
  {AWAY_TEAM_POSITION_NUMBER: "1"},
  {AWAY_TEAM_POSITION_NUMBER: "12"},
  {AWAY_TEAM_POINTS_FROM_TOP: ""},
])("flags inconsistent standings %j", changes => {
  expect(standingsIssue({...input, ...changes})).toBeTruthy();
});

test("a snapshot belongs to this slip, date and ordered fixture", () => {
  const row = {date: "2026-12-20", country: "Spain", league: "LaLiga", home_team: "Deportivo",
    away_team: "Real Madrid", engine_version: "test", snapshot: {input, candidates: []}};
  expect(() => validateSnapshot(row, input.BET_ID)).not.toThrow();
  const women = {...row, team_category:"Women", snapshot:{input:{...input, TEAM_CATEGORY:"Women"}, candidates:[]}};
  expect(() => validateSnapshot(women, input.BET_ID)).not.toThrow();
  expect(() => validateSnapshot({...women, team_category:"Men"}, input.BET_ID)).toThrow();
  expect(() => validateSnapshot(row, "other")).toThrow();
  expect(() => validateSnapshot({...row, date: "2026-12-21"}, input.BET_ID)).toThrow();
  expect(() => validateSnapshot({...row, away_team: "Other"}, input.BET_ID)).toThrow();
});
