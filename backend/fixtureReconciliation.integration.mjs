import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire, registerHooks} from "node:module";
import {resolve} from "node:path";

const root = new URL("../src/",import.meta.url).href;
registerHooks({
  resolve(specifier,context,nextResolve) {
    const extensionless = specifier.startsWith(".") && context.parentURL?.startsWith(root) && !/\.js$/.test(specifier);
    const result = nextResolve(extensionless ? specifier+".js" : specifier,context);
    return result.url.startsWith(root) ? {...result,format:"module"} : result;
  },
});

const require = createRequire(resolve(process.env.RS_TEST_MODULE_ROOT,"package.json"));
const {PGlite} = require("@electric-sql/pglite");
const {preview,reconcileAndMigrate} = await import("./fixtureReconciliation.mjs");
const {fixtureJoin,settledProspective,projectFixture} = await import("./fixturePersistence.cjs").then(mod => mod.default);
const db = await PGlite.create();
db.execMigration = sql => db.exec(sql);
try {
  await db.exec(readFileSync(new URL("../create-betslip-recommendations.sql",import.meta.url),"utf8"));
  await db.exec(`INSERT INTO betslip_recommendations
    (id,bet_id,date,country,league,home_team,away_team,bet_type,bet_selection,odds1,
     primary_recommendation,actual_result,actual_home_score,actual_away_score,created_at)
  SELECT id,'2026/08/20 - '||id,'2026-08-27','Spain','LaLiga','FC Barcelona','Athletic Bilbao',
    CASE WHEN id=628 THEN 'Straight Win' ELSE 'Over/Under' END,
    CASE WHEN id=628 THEN '1' WHEN id=730 THEN 'Under 2.5' ELSE 'Over 2.5' END,
    1.6,'Over 2.5',CASE WHEN id=678 THEN 'Loss' ELSE 'Win' END,
    CASE WHEN id=678 THEN 2 ELSE 5 END,CASE WHEN id=678 THEN 0 ELSE 2 END,'2026-08-20'
  FROM unnest(ARRAY[587,628,678,730]) AS id;
  INSERT INTO betslip_recommendations
    (id,bet_id,date,country,league,home_team,away_team,bet_type,bet_selection,
     odds1,primary_recommendation,actual_result,actual_home_score,actual_away_score,created_at)
  SELECT 1000+i*3+j,'2026/08/19 - '||(1000+i*3+j),'2026-08-27','Spain','Cup',
    'Home '||i,'Away '||i,'Straight Win','1',
    CASE WHEN i<=78 THEN 1.5+j/10.0 ELSE 2 END,
    CASE WHEN i<=78 AND j=1 THEN 'Away '||i ELSE 'Home '||i END,
    'Win',2,0,
    CASE WHEN i=2 THEN NULL WHEN i=3 THEN '2026-08-20'::timestamp
         WHEN i=4 THEN '2026-08-20'::timestamp-j*interval '1 hour'
         ELSE '2026-08-20'::timestamp+j*interval '1 hour' END
  FROM generate_series(1,427) AS i
  CROSS JOIN LATERAL generate_series(1,CASE WHEN i<=220 THEN 3 WHEN i<=223 THEN 2 ELSE 1 END) AS j;`);

  const report = await preview(db);
  assert.deepEqual(report.counts,{records:874,fixtures:428,associations:874,duplicateGroups:224,ambiguousGroups:78,conflictingScores:1,incomplete:0});
  assert.deepEqual(report.blockers,[]);
  const [ordered,missing,tied,reversed] = report.choices;
  assert.equal(ordered.source_row_id,1004);
  assert.equal(ordered.prospective_eligible,true);
  assert.deepEqual(ordered.differing_fields,["odds1","primary_recommendation"]);
  for (const choice of [missing,tied,reversed]) {
    assert.equal(choice.provenance,"uncertain");
    assert.equal(choice.prospective_eligible,false);
  }
  const retained = `SELECT id,bet_id,bet_selection,primary_recommendation,odds1,created_at,
    recommendation_generated_at FROM betslip_recommendations ORDER BY id`;
  const original = await db.query(retained);
  await db.exec("UPDATE betslip_recommendations SET odds1=2 WHERE id=1004");
  await assert.rejects(reconcileAndMigrate(db,report), /stale/);
  await db.exec("UPDATE betslip_recommendations SET odds1=1.6 WHERE id=1004");
  await db.exec("UPDATE betslip_recommendations SET actual_home_score=4 WHERE id=587");
  assert.ok((await preview(db)).blockers.some(item => /approved correction/.test(item.reason)));
  await db.exec("UPDATE betslip_recommendations SET actual_home_score=5 WHERE id=587");

  const failAfterCorrections = {
    query:(sql,args) => db.query(sql,args),
    execMigration:() => {throw Error("migration fault");},
  };
  await assert.rejects(reconcileAndMigrate(failAfterCorrections,report), /migration fault/);
  assert.equal((await db.query("SELECT actual_home_score FROM betslip_recommendations WHERE id=587")).rows[0].actual_home_score,5);
  const result = await reconcileAndMigrate(db,report);
  assert.deepEqual(result,{fixtures:428,associations:874,reconciled:78,corrected_fixture_rows:4});
  assert.deepEqual((await db.query(retained)).rows,original.rows);

  const scores = await db.query(`SELECT id,actual_home_score,actual_away_score,actual_result,
    your_bet_won,system_prediction_accurate FROM betslip_recommendations WHERE id<1000 ORDER BY id`);
  assert.deepEqual(scores.rows.map(Object.values),[
    [587,2,0,"Loss",false,false],[628,2,0,"Win",true,false],
    [678,2,0,"Loss",null,null],[730,2,0,"Win",true,false],
  ]);
  const canonical = (await db.query(fixtureJoin+" WHERE r.id IN (1004,1005) ORDER BY r.id")).rows.map(projectFixture);
  assert.deepEqual(canonical.map(row => [row.odds1,row.primary_recommendation,row.original_recommendation_generated_at,row.engine_version]),
    [[1.6,"Away 1",null,null],[1.6,"Away 1",null,null]]);
  assert.equal((await db.query(`SELECT count(*)::int AS n FROM (${settledProspective}) s WHERE s.id BETWEEN 1007 AND 1015`)).rows[0].n,0);
  console.log("RS17 isolated PostgreSQL engine: 428 fixtures, 874 preserved associations, 78 reconciled groups, all four Barcelona scores 2–0, settlement, stale-preview and rollback checks passed.");
} finally {
  await db.close();
}
