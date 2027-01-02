const assert = require("node:assert/strict");
const {test} = require("node:test");
const {accuracyFilters, buildPredictionAccuracy} = require("./predictionAccuracy.cjs");

function fixture(id, primary, overrides = {}) {
  return {
    fixture_id: id, fixture_date_iso: "2026-10-01", home_team: "York City", away_team: "York",
    actual_result: "Win", fixture_home_score: 2, fixture_away_score: 0, original_prediction: {primary_recommendation: primary},
    ...overrides,
  };
}

test("scores exact team identities, excludes pushes and unfinished fixtures, and keeps one pick per fixture", () => {
  const report = buildPredictionAccuracy([
    fixture("1", "York", {ai_pick: "York City"}),
    fixture("1", "York", {actual_result: "Win"}),
    fixture("2", "Over 2"),
    fixture("3", "York City", {actual_result: null, fixture_home_score: null, fixture_away_score: null}),
    fixture("4", "York City", {fixture_home_score: null, fixture_away_score: null, actual_result: "Win"}),
    fixture("5", "York City", {original_prediction: {recommendation: "York City to Win", secondary_recommendation: "Under 1.5"}}),
    fixture("6", "No clear winner"),
  ], accuracyFilters({}));
  const {correct, incorrect, push, pending, unscorable, total, accuracy} = report.primary;
  assert.deepEqual({correct, incorrect, push, pending, unscorable, total, accuracy},
    {correct: 1, incorrect: 1, push: 1, pending: 1, unscorable: 1, total: 2, accuracy: 50});
  assert.equal(report.fixtureCount, 5);
  assert.deepEqual(report.pairs.ai, {total: 1, primaryCorrect: 0, alternativeCorrect: 1, alternativeOnly: 1, primaryOnly: 0});
  assert.deepEqual(report.pairs.secondary, {total: 1, primaryCorrect: 1, alternativeCorrect: 0, alternativeOnly: 0, primaryOnly: 1});
});

test("handles explicit market tokens, conflicting evidence, and Primary market filtering", () => {
  const report = buildPredictionAccuracy([
    fixture("1", "1X", {ai_pick: "Draw"}),
    fixture("1", "1X", {ai_pick: "York City"}),
    fixture("2", "York or Draw"),
    fixture("3", "12"),
    fixture("4", "Away Win"),
    fixture("5", "York or Draw"),
    fixture("5", "York or Draw", {fixture_home_score: 1}),
  ], accuracyFilters({market: "Double Chance"}));
  assert.equal(report.primary.total, 2);
  assert.equal(report.primary.correct, 1);
  assert.equal(report.primary.unscorable, 1);
  assert.equal(report.ai.unscorable, 1);
  assert.equal(report.pairs.ai.total, 0);
  assert.equal(report.fixtureCount, 3);
});

test("validates filters and paginates details without changing aggregate counts", () => {
  for (const filters of [{from: "2026-02-30"}, {from: "2026-03-03", to: "2026-03-02"},
    {market: "Other"}, {page: "0"}, {page: ["1"]}]) assert.equal(accuracyFilters(filters), null);
  const rows = Array.from({length: 27}, (_, i) => fixture(String(i), "York City",
    {fixture_date_iso: i === 0 ? "2026-09-01" : "2026-10-01"}));
  const report = buildPredictionAccuracy(rows, accuracyFilters({from: "2026-10-01", page: "2"}));
  assert.equal(report.primary.total, 26);
  assert.equal(report.pages, 2);
  assert.equal(report.fixtures.length, 1);
});

test("scores alone cannot settle a pick and a confirmed duplicate counts once", () => {
  const live = fixture("live", "Over 1.5", {actual_result: "", fixture_home_score: 1});
  for (const actual_result of [null, "", "Pending", "Live", "Cancelled"]) {
    const report = buildPredictionAccuracy([{...live, actual_result}], accuracyFilters({}));
    assert.equal(report.primary.pending, 1);
    assert.equal(report.primary.total, 0);
  }
  const final = {...live, actual_result: "Win", fixture_away_score: 1};
  const {primary} = buildPredictionAccuracy([live, final], accuracyFilters({}));
  assert.equal(primary.correct, 1);
  assert.equal(primary.total, 1);
});

test("groups original picks by engine and filters all tiers before pagination", () => {
  const engine = "recommendation-v5@hybrid10-no-under";
  const hybrid = fixture("h", "", {engine_version: "other", original_prediction: {
    engine_version: engine, primary_recommendation: "1X", secondary_recommendation: "X2",
  }});
  const rows = [hybrid, hybrid, {...hybrid, fixture_id: "pending", fixture_confirmed: false},
    ...Array.from({length: 30}, (_, i) => fixture(String(i), "X2"))];
  const all = buildPredictionAccuracy(rows, accuracyFilters({}));
  assert.equal(all.primary.total, 31);
  assert.equal(all.byEngine.find(x => x.engine === "Legacy / unversioned").incorrect, 30);
  const only = buildPredictionAccuracy(rows, accuracyFilters({engine, market: "Double Chance"}));
  assert.equal(only.engines.length, 2);
  assert.equal(only.byEngine.length, 1);
  assert.equal(only.byEngine[0].accuracy, 100);
  assert.equal(only.primary.pending, 1);
  assert.equal(only.secondary.incorrect, 1);
  assert.equal(only.fixtures.length, 2);
  assert.equal(accuracyFilters({engine: [engine]}), null);
});

test("missed opportunities use unique original AVOIDs, confirmed scores and separate filters",()=>{
  const avoid = (id, pick, extra={})=>fixture(id,"AVOID",{bet_selection:pick,
    original_prediction:{primary_recommendation:"AVOID",engine_version:"v6"},...extra});
  const rows = [
    avoid(1,"1X",{home_team:"AL Arabi",away_team:"Al Hussein Irbid",original_candidates:[{recommendation:{bet:"Al Hussein Irbid or Draw"},eligibilityReasons:["Below minimum"]}],actual_result:null,fixture_home_score:null,fixture_away_score:null}),
    avoid(1,"X 2",{bet_id:"675",home_team:"AL Arabi",away_team:"Al Hussein Irbid",
      fixture_home_score:2,fixture_away_score:3,original_candidates:[
        {recommendation:{bet:"Al Hussein Irbid or Draw"},eligibilityReasons:["Below minimum"]}]}),
    avoid(2,"X2",{actual_result:"Loss"}), avoid(3,"Over 2"),
    avoid(4,"1X",{actual_result:null}), avoid(5,null),
    fixture(6,"1X",{original_prediction:{primary_recommendation:"1X",engine_version:"v6"}}),
    fixture(7,"AVOID",{bet_selection:"1X"}),avoid(8,"1X",{fixture_date_iso:"2025-01-01"}),
  ];
  const report=buildPredictionAccuracy(rows,accuracyFilters({engine:"v6",from:"2026-01-01",market:"Double Chance"}));
  const stats=report.opportunities;
  assert.equal(report.primary.total,1);
  assert.deepEqual([stats.avoids,stats.correct,stats.incorrect,stats.push,stats.pending,stats.unscorable,stats.accuracy],
    [5,1,1,1,1,1,50]);
  assert.deepEqual([stats.settled,stats.recommended],[5,1]);
  assert.equal(stats.missed[0].slip,"675");
  assert.equal(stats.missed[0].reason,"Below minimum");
  assert.equal(stats.engines[0].name,"v6");
  assert.equal(stats.markets[0].name,"X2");
});

test("void slips contribute no pending picks or missed opportunities even with a shared score", () => {
  const {projectBetslip} = require("./fixturePersistence.cjs");
  const voided = fixture(1,"Home Win",{actual_result:"Void",fixture_confirmed:true});
  const postponed = fixture(2,"AVOID",{actual_result:" POSTPONED ",bet_selection:"1X"});
  assert.equal(projectBetslip(voided).actual_home_score,null);
  assert.equal(projectBetslip(voided).actual_result,"Void");
  const report = buildPredictionAccuracy([voided,postponed],accuracyFilters({}));
  assert.equal(report.primary.pending,0);
  assert.equal(report.primary.total,0);
  assert.equal(report.opportunities.avoids,0);
  const other = fixture(1,"Home Win",{fixture_confirmed:true});
  assert.equal(buildPredictionAccuracy([voided,other],accuracyFilters({})).primary.total,1);
});
