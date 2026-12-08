import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {predictionFields} from "./fixturePersistence.cjs";
import {evaluateRecommendation} from "./recommendationSettlement.cjs";
import {evaluateRecommendationOutcome} from "../src/services/recommendationOutcomeService.js";
import {classifyMarketFamily, extractTotalsSideAndLine} from "../src/services/marketClassificationService.js";

const input = readFileSync(new URL("../migrations/fixture-reconciliation-input.sql", import.meta.url), "utf8");
const migrationFile = readFileSync(new URL("../migrations/fixture-recommendation-storage.sql", import.meta.url), "utf8");
const migration = migrationFile.match(/^(?:--[^\n]*\n)*BEGIN;\n([\s\S]+)\nCOMMIT;\s*$/)?.[1];
if (!migration) throw Error("Expected the fixture storage migration to be wrapped in one transaction");
const expected = {records:874, fixtures:428, associations:874, duplicateGroups:224, ambiguousGroups:78, conflictingScores:1, incomplete:0};
const expectedScores = new Map([[587,[5,2]], [628,[5,2]], [678,[2,0]], [730,[5,2]]]);
const barcelona = ["2026-08-27","spain","laliga","fc barcelona","athletic bilbao"];

const normalize = value => String(value ?? "").trim().toLowerCase().replace(/\s+/g," ");
const fixtureKey = row => [row.fixture_date,row.country_key,row.league_key,row.home_key,row.away_key];
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const score = row => [row.actual_home_score,row.actual_away_score];
const outcome = (home,away) => home > away ? "home win" : home < away ? "away win" : "draw";
const digest = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const isFixtureResult = result => ["home win","away win","draw"].includes(normalize(result));

function conflictingScores(rows) {
  const bySide = [0,1].map(side => rows.map(row => score(row.snapshot)[side]).filter(value => value != null));
  const results = rows.flatMap(({snapshot}) => {
    const [home,away] = score(snapshot);
    return [
      ...(isFixtureResult(snapshot.actual_result) ? [normalize(snapshot.actual_result)] : []),
      ...(home != null && away != null ? [outcome(home,away)] : []),
    ];
  });
  return bySide.some(values => values.some(value => value < 0) || new Set(values).size > 1) ||
    new Set(results).size > 1;
}

function reconcilePrediction(rows) {
  const values = key => rows.map(row => row.snapshot[key] ?? null);
  const differingFields = predictionFields.filter(key => new Set(values(key).map(value => JSON.stringify(value))).size > 1);
  if (!differingFields.length) return null;

  // Input is ordered by ID. IDs can corroborate storage order, but cannot prove it.
  const [first, second] = rows;
  const ordered = rows.every((row,index) =>
    row.stored_at && (!row.snapshot.recommendation_generated_at ||
      row.snapshot.recommendation_generated_at.slice(0,10) <= row.stored_at.slice(0,10)) && (index === 0 || rows[index - 1].stored_at <= row.stored_at)) &&
    first.stored_at < second.stored_at;
  const {capture_kind} = first.snapshot;
  const prospective = ordered && (!capture_kind || capture_kind === "live") &&
    first.stored_at.slice(0,10) < first.fixture_date;
  return {
    fixture: fixtureKey(first),
    source_row_id: first.snapshot.id,
    provenance: ordered ? "ordered" : "uncertain",
    prospective_eligible: Boolean(prospective),
    rationale: ordered
      ? "Unique earliest recorded storage timestamp, complete timestamps and corroborating ID order."
      : "Storage timestamps are missing, tied at the earliest position or disagree with ID order. Lowest ID supplies a display snapshot only.",
    differing_fields: differingFields,
    rows: rows.map(({snapshot,stored_at}) => ({
      id: snapshot.id,
      stored_at,
      booking_date: String(snapshot.bet_id).match(/^(\d{4}\/\d{2}\/\d{2})\s*-\s*\d+$/)?.[1] ?? null,
      generated_at: snapshot.recommendation_generated_at ?? null,
    })),
  };
}

function settle(row) {
  const fixture = {...row, actual_home_score:2, actual_away_score:0};
  const selection = normalize(row.bet_selection);
  const family = classifyMarketFamily(row.bet_type);
  const totals = family === "Over/Under" ? extractTotalsSideAndLine(row) : null;
  const team = normalize(row.team_included);
  let userPick = selection;
  if (totals) userPick = `${totals.side} ${totals.line}`;
  if (family === "Straight Win" && ["win","to win"].includes(selection)) userPick = team;
  if (family === "Straight Win" && ["home","away"].includes(selection)) userPick = `${selection} win`;
  if (family === "Double Chance" && /^double chance(?: (1x|x2|12))?$/.test(selection)) {
    userPick = selection.split(" ").at(-1);
  }
  const pushed = totals?.line === 2;
  const userWon = family === "Other" ? null : evaluateRecommendationOutcome(userPick,fixture);
  if (userWon === null && !pushed) throw Error(`Selection needs manual settlement review for legacy row ${row.id}`);
  const actualResult = isFixtureResult(row.actual_result) ? "Home Win" : pushed ? "Push" : userWon ? "Win" : "Loss";
  const recommendation = pick => evaluateRecommendation(pick,row.home_team,row.away_team,2,0,actualResult);
  const primary = recommendation(row.primary_recommendation ?? row.recommendation);
  const secondary = recommendation(row.secondary_recommendation);
  const tertiary = recommendation(row.tertiary_recommendation);
  const systemCorrect = primary ?? secondary ?? tertiary;
  const [analysisType, insight] = systemCorrect === null || pushed
    ? ["Not Evaluated", "One or more selections could not be evaluated as a win or loss."]
    : userWon && systemCorrect ? ["Both Correct", "Both selections won against the actual score."]
    : userWon ? ["You Won, System Wrong", "Your bet won but the system selection lost."]
    : systemCorrect ? ["System Right, You Lost", "The system selection won but your bet lost."]
    : ["Both Wrong", "Both selections lost."];
  return {
    actual_result: actualResult, actual_home_score:2, actual_away_score:0,
    prediction_accurate:systemCorrect, system_prediction_accurate:systemCorrect, your_bet_won:userWon,
    analysis_type:analysisType, insight,
  };
}

async function inspect(client) {
  const {rows} = await client.query(input);
  const groups = new Map();
  const blockers = [];
  const counts = {...Object.fromEntries(Object.keys(expected).map(key => [key,0])),records:rows.length};
  for (const row of rows) {
    const keys = fixtureKey(row);
    if (keys.some(value => !value) || !String(row.snapshot.bet_id ?? "").trim()) {
      counts.incomplete++;
      continue;
    }
    const key = JSON.stringify(keys);
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(row);
  }
  const choices = [];
  for (const group of groups.values()) {
    counts.associations += new Set(group.map(row => row.snapshot.bet_id)).size;
    counts.duplicateGroups += Number(group.length > 1);
    if (conflictingScores(group)) {
      counts.conflictingScores++;
      if (!same(fixtureKey(group[0]),barcelona)) blockers.push({fixture:fixtureKey(group[0]), reason:"Unapproved score conflict"});
    }
    const choice = reconcilePrediction(group);
    if (choice) choices.push(choice);
  }
  counts.fixtures = groups.size;
  counts.ambiguousGroups = choices.length;
  if (!same(counts,expected)) blockers.push({reason:"Legacy counts differ from the approved RS17 preflight",expected});
  const fixture = groups.get(JSON.stringify(barcelona)) ?? [];
  const corrections = [];
  if (!same(fixture.map(row => row.snapshot.id),[...expectedScores.keys()]) ||
      fixture.some(({snapshot}) => !same(score(snapshot),expectedScores.get(snapshot.id)))) {
    blockers.push({reason:"Barcelona fixture identity, row IDs or original scores differ from the approved correction"});
  } else {
    for (const {snapshot} of fixture) {
      if (snapshot.id === 678) continue;
      try {
        const after = settle(snapshot);
        const before = Object.fromEntries(Object.keys(after).map(key => [key,snapshot[key]]));
        corrections.push({id:snapshot.id,before,after});
      } catch (error) {
        blockers.push({reason:error.message});
      }
    }
  }
  const {rows:[objects]} = await client.query(`SELECT to_regclass('recommendation_fixtures') AS fixtures,
    to_regclass('recommendation_fixture_betslips') AS provisional`);
  if (objects.fixtures || objects.provisional) blockers.push({reason:"An existing fixture migration object was found"});
  return {version:"RS17",snapshot_sha256:digest(rows),counts,blockers,choices,corrections};
}

export async function preview(client) {
  await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  try {
    return await inspect(client);
  } finally {
    await client.query("ROLLBACK");
  }
}

export async function reconcileAndMigrate(client, reviewed) {
  await client.query("BEGIN");
  try {
    await client.query("LOCK TABLE betslip_recommendations IN ACCESS EXCLUSIVE MODE");
    const current = await inspect(client);
    if (!same(current,reviewed) || current.blockers.length) throw Error("Preview is stale or contains unresolved blockers");
    for (const {id,after} of current.corrections) {
      const result = await client.query(`UPDATE betslip_recommendations SET
        actual_result=$1, actual_home_score=$2, actual_away_score=$3, prediction_accurate=$4,
        system_prediction_accurate=$5, your_bet_won=$6, analysis_type=$7, insight=$8,
        updated_at=NOW(), result_updated_at=NOW()
        WHERE id=$9 AND actual_home_score=5 AND actual_away_score=2`,
        [...Object.values(after),id]);
      if ((result.rowCount ?? result.affectedRows) !== 1) throw Error(`Guarded correction failed for row ${id}`);
    }
    await client.query(`CREATE TEMP TABLE fixture_reconciliation_choices (
      source_row_id integer PRIMARY KEY, report jsonb NOT NULL
    ) ON COMMIT DROP`);
    for (const choice of current.choices) {
      await client.query("INSERT INTO fixture_reconciliation_choices VALUES ($1,$2)",[choice.source_row_id,JSON.stringify(choice)]);
    }
    await client.execMigration(migration);
    const {rows:[totals]} = await client.query(`SELECT
      (SELECT count(*) FROM recommendation_fixtures)::int AS fixtures,
      (SELECT count(*) FROM betslip_recommendations WHERE fixture_id IS NOT NULL)::int AS associations,
      (SELECT count(*) FROM recommendation_fixtures WHERE reconciliation IS NOT NULL)::int AS reconciled,
      (SELECT count(*) FROM betslip_recommendations WHERE id IN (587,628,678,730)
       AND actual_home_score=2 AND actual_away_score=0)::int AS corrected_fixture_rows`);
    if (!same(totals,{fixtures:428,associations:874,reconciled:78,corrected_fixture_rows:4})) {
      throw Error("Post-migration verification failed");
    }
    await client.query("COMMIT");
    return totals;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}
