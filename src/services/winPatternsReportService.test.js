import {verifiedMarketOutcome} from "./historicalSelectionOutcomeService";
import {prepareDashboardHistory} from "./dashboardService";
import {lossStats, oddsBucket, pageLossGroups, prepareLossReport, scopeLossReport, recentLossSelections} from "./lossPatternsReportService";
import {groupWinReport, prepareWinReport, recentWinSelections, scopeWinReport, winDefaults, winStats} from "./winPatternsReportService";

const row = (overrides = {}) => ({
  DATE:"2026-10-01", COUNTRY:"ZA", LEAGUE:"Premier", HOME_TEAM:"United", AWAY_TEAM:"City",
  HOME_SCORE:2, AWAY_SCORE:0, BET_TYPE:"Win", BET_SELECTION:"1", TEAM_INCLUDED:"City",
  ODDS1:"1.60", ODDS2:"4.2", RESULT:"Win", ...overrides,
});
const total = (line, overrides) => row({BET_TYPE:"Over/Under", BET_SELECTION:`Over ${line}`, ...overrides});
const report = bets => prepareWinReport(prepareDashboardHistory(bets), bets);
const filtered = (prepared, filters) => scopeWinReport(prepared, {...winDefaults, ...filters}).records;

test("reconciles filtered canonical populations, binary totals, prices and chronological windows with Loss Patterns", () => {
  const data = [row(), row({BET_ID:"other slip"}), total(1.5), total(2.5,{RESULT:"Loss"}),
    row({DATE:"2026-09-30", RESULT:"Loss"}), row({DATE:"2025-10-01", COUNTRY:"GB"}),
    row({LEAGUE:"Other"}), row({DATE:"bad"}), row({DATE:"2026-10-06",RESULT:"Win"}),
    row({DATE:"2026-10-06",RESULT:"Loss"}), ...["Pending","Void","Push","Other"].map((RESULT,i) => row({DATE:`2026-10-1${i}`,RESULT}))];
  const win = report(data);
  const loss = prepareLossReport(prepareDashboardHistory(data), data);
  expect(win.diagnostics).toMatchObject({duplicates:2, conflicts:1, pending:1, void:1, push:1, unknown:1, unresolvedDates:1});
  expect(winStats(win.records)).toMatchObject({wins:5,losses:2,sample:7,winningFixtures:3});
  for (const filters of [{}, {country:"za"}, {league:'["za","other"]'}, {market:'["family","Over/Under"]'},
    {market:JSON.stringify(["exact",JSON.stringify(["straight win","home"])])}, {venue:"home",search:"UNITED"}, {venue:"away",search:"CITY"},
    {days:"custom",from:"2026-09-30",to:"2026-10-01"}, {days:"30",country:"za"}]) {
    const options = {...winDefaults, ...filters};
    const w = filtered(win,options);
    const l = scopeLossReport(loss,options).records;
    expect(w.map(r => [r.key,r.marketKey,r.scopedParticipants,r.score,r.odds.price]))
      .toEqual(l.map(r => [r.key,r.marketKey,r.scopedParticipants,r.score,r.odds.price]));
    const {wins,losses,sample,rate,priced} = winStats(w);
    expect(lossStats(l)).toMatchObject({wins,losses,sample,priced});
    expect(wins+losses).toBe(sample);
    if (sample) expect(rate+lossStats(l).rate).toBeCloseTo(100,12);
    expect(recentWinSelections(w).periods.map(p => p.sample)).toEqual(recentLossSelections(l).periods.map(p => p.sample));
  }
  const teams = groupWinReport(filtered(win),{...winDefaults,view:"teams",minimum:1});
  expect(teams.rows.filter(r => r.label === "United")).toHaveLength(3);
  expect(groupWinReport(filtered(win),{...winDefaults,view:"months",minimum:1}).rows.map(r => r.label))
    .toEqual(expect.arrayContaining(["2025-10","2026-09","2026-10"]));
  expect(recentWinSelections(filtered(win)).tiedDays).toBe(1);
});

test("applies exact price sources, odds bands, and recipe attribution without pooling goal lines", () => {
  const bets = [row({SELECTION_ODDS:"9"}), total(1.5,{SELECTION_ODDS:"1.4"}),
    total(2.5,{SELECTION_ODDS:"1.7",RESULT:"Loss"}), total(3.5), total(4.5,{SELECTION_ODDS:"2.1x"}),
    total(5.5,{SELECTION_ODDS:"2",BET_SELECTION_ODDS:"3"}),
    row({BET_TYPE:"Double Chance",BET_SELECTION:"12",SELECTION_ODDS:"2.5"})];
  const prepared = report(bets);
  expect(prepared.diagnostics).toMatchObject({missingOdds:1,invalidOdds:1,ambiguousOdds:1});
  expect(prepared.records.find(r => r.selection === "Home").odds).toMatchObject({price:1.6,source:"Straight-win side odds"});
  const recipes = groupWinReport(filtered(prepared),{...winDefaults,view:"recipes",minimum:1});
  expect(recipes.rows).toHaveLength(4);
  expect(recipes.rows.find(r => r.label === "Over 1.5")).toMatchObject({competition:"Both participants · Recorded selection odds · 1.40 to below 1.70",marketLift:0,overallLift:100-600/7});
  expect(pageLossGroups(recipes.rows,{key:"overallLift",direction:"asc"},1,25).rows[0]).toMatchObject({label:"Over 2.5",overallLift:-600/7});
  expect([1.39,1.4,1.7,2,2.5,3.5,5].map(oddsBucket)).toEqual([
    "Below 1.40","1.40 to below 1.70","1.70 to below 2.00","2.00 to below 2.50",
    "2.50 to below 3.50","3.50 to below 5.00","5.00 and above",
  ]);
});

test("computes lift from full-precision scope before qualification and withholds mixed-market lift", () => {
  const prepared = report([row(), row({DATE:"2026-10-02",RESULT:"Loss",ODDS1:"1.7"}), row({DATE:"2026-10-03",RESULT:"Loss",ODDS1:"1.7"}),
    total(2.5,{RESULT:"Loss"}), total(2.5,{DATE:"2026-10-02",RESULT:"Loss"}),
    total(2.5,{DATE:"2026-10-03",RESULT:"Win"}), total(2.5,{DATE:"2026-10-04",RESULT:"Loss"})]);
  const records = filtered(prepared);
  const recipes = groupWinReport(records,{...winDefaults,view:"recipes",minimum:2});
  expect(recipes.rows[0]).toMatchObject({rate:0, overallLift:-200/7, marketLift:-100/3});
  const team = groupWinReport(records,{...winDefaults,view:"teams",minimum:1}).rows.find(r => r.label === "United");
  expect(team.marketLift).toBeNull();
  expect(team.overallLift).toBe(0);
  expect(winStats([])).toMatchObject({rate:null,interval:null});
  expect(winStats(records.filter(r => r.outcome === "loss")).interval[0]).toBe(0);
  expect(winStats(records).interval[1]).toBeCloseTo(64.11,1);
});

test("keeps recorded wins separate from verified selections and excludes unusable scores", () => {
  const data = [row(), total(1.5), total(2), total(2.5),
    row({DATE:"2026-10-02",HOME_SCORE:"bad"}), row({DATE:"2026-10-03",HOME_SCORE:"",AWAY_SCORE:""}),
    row({DATE:"2026-10-04",MATCH_STATUS:"Scheduled"}), row({DATE:"2026-10-05"}), row({DATE:"2026-10-05",HOME_SCORE:3})];
  const prepared = report(data);
  expect(prepared.diagnostics).toMatchObject({confirmedWins:2,contradictedWins:1,winsWithPushScore:1,conflictingScores:1});
  const [group] = groupWinReport(filtered(prepared),{...winDefaults,view:"scores",minimum:3}).rows;
  expect(group).toMatchObject({label:"2–0",sample:4,confirmedWins:2,winningFixtures:1,rate:null,interval:null});
  expect(["Home","Away","Draw"].map(selection => verifiedMarketOutcome({score:[1,1],family:"Straight Win",selection}))).toEqual(["loss","loss","win"]);
  expect(["1X","X2","12"].map(selection => verifiedMarketOutcome({score:[1,1],family:"Double Chance",selection}))).toEqual(["win","win","loss"]);
});

test("exposes exact draw without a backed team and excludes mixed valid and invalid price evidence", () => {
  const draw = row({BET_SELECTION:"Draw", DATE:"2026-10-02", HOME_SCORE:1, AWAY_SCORE:1,SELECTION_ODDS:"3.5"});
  const bets = [draw,total(1.5,{SELECTION_ODDS:"1.6"}),total(1.5,{SELECTION_ODDS:"invalid"})];
  const prepared = report(bets);
  const drawKey = prepared.marketOptions[1][1].find(([,label]) => label.endsWith("Draw"))[0];
  const [selection] = filtered(prepared,{market:drawKey});
  expect(selection).toMatchObject({scoreOutcome:"win",participants:[]});
  expect(filtered(prepared,{market:drawKey,venue:"home"})).toEqual([]);
  const groups = groupWinReport(filtered(prepared),{...winDefaults,view:"recipes",minimum:1});
  expect(groups.rows).toHaveLength(1);
  expect(groups.rows[0].competition).toBe("Both participants · Recorded selection odds · 3.50 to below 5.00");
  expect(groups.coverage.find(row => row.label === "Over 1.5")).toMatchObject({covered:0,sample:1});
});
