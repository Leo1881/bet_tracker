import {categoryLabels, sourceNames, teamCategory} from "./teamCategory";
import {convertSheetsDataToBets} from "./sheetsFixtureImport";
import {indexForm} from "../services/teamForm";

const game = {DATE:"2026-12-12", COUNTRY:"NL", LEAGUE:"Cup", HOME_TEAM:"Twente",
  AWAY_TEAM:"Ajax", TEAM_INCLUDED:"Twente", RESULT:"Win", HOME_SCORE:2, AWAY_SCORE:0};

test("category import follows headers and normalizes aliases", () => {
  for (const headers of [["TEAM_CATEGORY","HOME_TEAM"],["HOME_TEAM"," team_category "]]) {
    const [row] = convertSheetsDataToBets([headers, headers.map(key => key === "HOME_TEAM" ? "Ajax" : " woman ")]);
    expect(categoryLabels(row).HOME_TEAM).toBe("Ajax [Women]");
  }
  expect(teamCategory("U-21")).toBe("U21");
  expect(teamCategory("unknown")).toBe("");
  expect(teamCategory("")).toBe("");
});

test("the same club has independent results on the same day", () => {
  const rows = ["Men","Women","U19","Reserve"].map((TEAM_CATEGORY,i) =>
    ({...game, TEAM_CATEGORY, HOME_SCORE:i}));
  const teams = indexForm(rows,"2026-12-13");
  expect(teams).toHaveLength(8);
  expect(teams.find(t => t.name === "Twente [Women]").games[0].margin).toBe(1);
  expect(teams.find(t => t.name === "Twente").games[0].margin).toBe(0);
});

test("labels survive refresh but never leak into saved names or candidates", () => {
  const input = {...game, TEAM_CATEGORY:"Women"};
  const labeled = categoryLabels(input);
  expect(categoryLabels(labeled)).toEqual(labeled);
  expect(sourceNames(labeled)).toEqual(input);
  const upload = sourceNames({team_category:"Women", home_team:labeled.HOME_TEAM,
    away_team:labeled.AWAY_TEAM, snapshot:{input:labeled,candidates:[{bet:labeled.HOME_TEAM+" or Draw"}]}});
  expect(upload.snapshot).toEqual({input,candidates:[{bet:"Twente or Draw"}]});
  expect(upload.home_team).toBe("Twente");
  expect(categoryLabels({...input,TEAM_INCLUDED:"Over 1.5"}).TEAM_INCLUDED).toBe("Over 1.5");
});
