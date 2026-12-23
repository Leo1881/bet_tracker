// Run with RS_TEST_MODULE_ROOT pointing to a directory with PGlite and its socket adapter.
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {randomBytes} from "node:crypto";
import {once} from "node:events";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {createServer} from "node:net";
import {resolve} from "node:path";

const require = createRequire(resolve(process.env.RS_TEST_MODULE_ROOT, "package.json"));
const {PGlite} = require("@electric-sql/pglite");
const {PGLiteSocketServer} = require("@electric-sql/pglite-socket");
const read = name => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
const bootstrap = read("create-betslip-recommendations.sql");
const preflight = read("migrations/fixture-recommendation-preflight.sql");
const migration = read("migrations/fixture-recommendation-storage.sql");

const db = await PGlite.create();
await db.exec(bootstrap);
await db.exec(`INSERT INTO betslip_recommendations
 (bet_id,date,country,league,home_team,away_team,bet_selection,primary_recommendation,odds1,actual_home_score,actual_away_score)
 VALUES
 ('legacy-a','2020-01-01','Test','Cup','One','Two','1','One to Win',1.50,2,0),
 ('legacy-b','2020-01-01',' test ',' CUP ',' One ','Two','X','Draw',1.50,1,0)`);
const report = (await db.exec(preflight)).flatMap(result => result.rows);
assert.equal(Number(report.find(row => "legacy_rows" in row).ambiguous_prediction_groups), 1);
assert.equal(Number(report.find(row => "legacy_rows" in row).conflicting_score_groups), 1);
await assert.rejects(db.exec(migration), /Conflicting fixture scores/);
await db.exec("ROLLBACK");
await db.exec("UPDATE betslip_recommendations SET actual_home_score=2 WHERE bet_id='legacy-b'");
await assert.rejects(db.exec(migration), /Ambiguous original predictions/);
await db.exec("ROLLBACK");
await db.exec("UPDATE betslip_recommendations SET primary_recommendation='One to Win' WHERE bet_id='legacy-b'");
await db.exec(migration);
const legacy = await db.query(`SELECT r.bet_selection,f.original_prediction,r.actual_home_score,r.actual_away_score
 FROM betslip_recommendations r JOIN recommendation_fixtures f ON f.id=r.fixture_id ORDER BY r.id`);
assert.deepEqual(legacy.rows.map(row => row.bet_selection), ["1","X"]);
assert.deepEqual(legacy.rows.map(row => row.original_prediction), [
  {odds1:1.5,primary_recommendation:"One to Win"}, {odds1:1.5,primary_recommendation:"One to Win"},
]);
assert.deepEqual(legacy.rows.map(row => [row.actual_home_score,row.actual_away_score]), [[2,0],[2,0]]);
// Start the application with no production environment or dotenv file in its working directory.
await db.exec("TRUNCATE betslip_recommendations, recommendation_fixtures RESTART IDENTITY");
const portProbe = createServer().listen(0, "127.0.0.1");
await once(portProbe, "listening");
const port = portProbe.address().port;
await new Promise(resolve => portProbe.close(resolve));
const socket = new PGLiteSocketServer({db,host:"127.0.0.1",port:0});
await socket.start();
const dbPort = Number(socket.getServerConn().split(":").at(-1));
const origin = `http://127.0.0.1:${port}`;
const password = randomBytes(32).toString("hex");
const server = spawn(process.execPath, [new URL("../server.js",import.meta.url).pathname], {
  cwd: "/tmp",
  env: {
    HOST:"127.0.0.1", PORT:String(port), APP_ORIGIN:origin, TZ:"Africa/Johannesburg",
    APP_AUTH_USER:"test-owner", APP_AUTH_PASSWORD:password,
    DB_HOST:"127.0.0.1", DB_PORT:String(dbPort), DB_NAME:"postgres",
    DB_USER:"postgres", DB_PASSWORD:"", DB_SSL:"false",
  },
  stdio:["ignore","pipe","pipe"],
});
let logs = "";
server.stderr.on("data", chunk => {logs += chunk;});
const headers = {Authorization:"Basic "+Buffer.from("test-owner:"+password).toString("base64"),
  Origin:origin, "Content-Type":"application/json"};
const route = "/api/betslip-recommendations";
async function request(path="", body, method="POST", expected=200) {
  const response = await fetch(origin+route+path, {headers,
    ...(body === undefined ? {} : {method,body:JSON.stringify(body)})});
  const data = await response.json();
  assert.equal(response.status,expected,JSON.stringify(data));
  return data;
}
const upload = (bet_id, recommendations, extra={}) =>
  request("", {bet_id,betslip_id:"upload-"+bet_id,recommendations,...extra});
const fixture = index => ({
  date:"2099-01-01",country:"Test Land",league:"Cup",home_team:"Home "+index,away_team:"Away "+index,
  bet_type:"Straight Win",bet_selection:"1",team_included:"Home "+index,
  odds1:1.7,odds2:3,oddsx:2.9,primary_recommendation:"Home "+index+" to Win",
  primary_confidence:85,model_score:85,risk_classification:"Low",evidence_classification:"Medium",
  score_evidence:"Historical",engine_version:"fixture-test-version",market_odds:1.7,
});
async function counts(fixtures, associations) {
  const result = await db.query(`SELECT (SELECT count(*) FROM recommendation_fixtures) AS fixtures,
    (SELECT count(*) FROM betslip_recommendations) AS associations`);
  assert.deepEqual(Object.values(result.rows[0]).map(Number),[fixtures,associations]);
}

try {
  await Promise.race([
    new Promise(resolve => server.stdout.on("data", chunk => {if(chunk.includes("Server running")) resolve();})),
    once(server,"exit").then(() => {throw Error("Server exited");}),
    new Promise((_,reject) => setTimeout(() => reject(Error("Server startup timed out")),10000).unref()),
  ]);
  const first = Array.from({length:50}, (_,index) => fixture(index));
  assert.equal((await upload("A",first)).stored,50);
  for (const result of ["", "Pending", "Live", "Void", "Cancelled"]) {
    const live = {...first[3],result,home_score:1,away_score:0};
    assert.equal((await request("/compare",{bet_id:"A",results:[live]})).updated,0);
  }
  assert.equal((await request("/tier-accuracy")).primary.total,0);
  const final = {...first[3],result:"Win",home_score:2,away_score:0};
  assert.equal((await request("/compare",{bet_id:"A",results:[final]})).updated,1);
  const second = first.slice(3).map(row => ({...row,country:" test   LAND ",league:" cup ",
    bet_selection:"2",odds1:9,primary_recommendation:"Changed",engine_version:"different"}))
    .concat([fixture(50), fixture(51), {...fixture(3),date:"2099-01-02"}]);
  assert.equal((await upload("B",second)).stored,50);
  await counts(53,100);
  assert.equal((await upload("B",second)).skipped,50);
  await counts(53,100);
  const [b] = (await request("?bet_id=B")).filter(row => row.home_team === "Home 3" && row.date.startsWith("2099-01-01"));
  assert.equal(b.primary_recommendation,"Home 3 to Win");
  assert.equal(Number(b.odds1),1.7);
  assert.equal(b.engine_version,"fixture-test-version");
  assert.equal(b.risk_classification,"Low");
  assert.equal(b.evidence_classification,"Medium");
  assert.equal(b.bet_selection,"2");
  assert.equal((await request("?bet_id=A")).find(row => row.home_team === "Home 3").bet_selection,"1");
  const recurring = (await request("?bet_id=B")).find(row => row.home_team === "Home 3" && row.date.startsWith("2099-01-02"));
  assert.notEqual(recurring.fixture_id,b.fixture_id);
  assert.equal(recurring.actual_home_score,null);
  assert.deepEqual([b.actual_home_score,b.actual_away_score],[2,0]);
  const result = await request("/compare",{bet_id:"B",results:[{...final,bet_selection:"2",away_score:1}]});
  assert.equal(result.conflicts,1);
  const accuracy = await request("/tier-accuracy?from=2099-01-01&to=2099-01-01&market=Straight+Win");
  assert.equal(accuracy.primary.total, 1);
  assert.equal(accuracy.primary.correct, 1);
  assert.equal(accuracy.primary.pending, 51);
  assert.equal(accuracy.fixtureCount, 52);
  assert.equal(accuracy.fixtures.length, 25);
  assert.equal((await request("/tier-accuracy?to=2098-12-31")).fixtureCount, 0);
  await request("/tier-accuracy?from=2099-02-30", undefined, "GET", 400);
  assert.equal((await request("/calibration")).markets["Straight Win"].total,1);

  const past = {...fixture(60),date:"2020-01-02"};
  await request("",{bet_id:"R",recommendations:[past]},"POST",400);
  await request("",{bet_id:"R",confirm_past_fixtures:true,recommendations:[{...past,date:"2020-02-31"}]},"POST",400);
  await upload("R",[past],{confirm_past_fixtures:true});
  await upload("L",[past],{confirm_past_fixtures:true,generated_at:"2020-01-01T10:00:00.000Z"});
  assert.equal((await request("?bet_id=R"))[0].capture_kind,"retrospective");
  assert.equal((await request("?bet_id=L"))[0].capture_kind,"late_original");
  await request("/compare",{bet_id:"L",results:[{...past,result:"Win",home_score:3,away_score:0}]});
  assert.equal((await request("/tier-accuracy")).primary.total,1);

  await request("/batch",{bet_id:"A",betslip_id:"upload-A",expected_count:50},"DELETE");
  await counts(54,52);
  assert.equal((await request("?bet_id=A")).length,0);
  assert.equal((await request("?bet_id=B")).length,50);
  assert.equal((await upload("B",[{...second[0],team_category:"Men"}])).skipped,1);
  const men = {...fixture(99), team_category:"Men"};
  const women = {...men, team_category:"Women", primary_recommendation:"Over 1.5"};
  assert.equal((await upload("mixed",[men,women])).stored,2);
  assert.equal((await upload("mixed",[men,women])).skipped,2);
  assert.equal((await request("/ai-opinion",{...women,ai_pick:"Over 1.5"})).updated,1);
  const settled = {...women,result:"Win",home_score:2,away_score:0};
  assert.equal((await request("/compare",{bet_id:"mixed",results:[settled]})).updated,1);
  const mixed = await request("?bet_id=mixed");
  assert.equal(mixed.find(r => r.team_category === "Men").actual_home_score,null);
  assert.equal(mixed.find(r => r.team_category === "Women").actual_home_score,2);
  // Same Sheet3 snapshot, independent picks and one confirmed score.
  const braga = {...fixture(100), home_team:"SC Braga", away_team:"Academico de Viseu FC",
    team_category:"Men", team_included:"SC Braga"};
  const save = (id, pick, engine, day) => upload(id, [{...braga,
    engine_version:engine, primary_recommendation:pick,
    secondary_recommendation:engine === "v4" ? "Over 1.5" : null,
    snapshot:{candidates:[], input:{BET_ID:id, DATE:braga.date, COUNTRY:braga.country,
      LEAGUE:braga.league, TEAM_CATEGORY:"Men", HOME_TEAM:braga.home_team, AWAY_TEAM:braga.away_team,
      HOME_TEAM_POSITION_NUMBER:"Cup", HOME_TEAM_POINTS_FROM_TOP:"Cup", HOME_TEAM_POINTS_FROM_BOTTOM:"Cup",
      AWAY_TEAM_POSITION_NUMBER:"Cup", AWAY_TEAM_POINTS_FROM_TOP:"Cup", AWAY_TEAM_POINTS_FROM_BOTTOM:"Cup",
      TOTAL_TEAMS_IN_LEAGUE:"Cup"}}}], {generated_at:"2025-01-0"+day+"T05:00:00.000Z"});
  await save("663","UNDER 4.5","v4",1);
  await save("664","AVOID","v5",2);
  await save("666","AVOID","v5",3);
  await save("664","Over 1.5","retry",4);
  await save("667","Over 1.5","v5",5);
  assert.equal((await request("?bet_id=664"))[0].primary_recommendation,"AVOID");
  await request("/compare",{bet_id:"663",results:[{...braga,result:"Win",home_score:3,away_score:2}]});
  const [original] = await request("?bet_id=663");
  assert.equal(original.system_primary_correct,false);
  assert.equal(original.system_secondary_correct,true);
  for (const id of ["664","666"]) {
    const rows = await request("?bet_id="+id);
    assert.equal(rows.length,1);
    const [row] = rows;
    assert.equal(row.engine_version,"v5");
    assert.equal(row.primary_recommendation,"AVOID");
    assert.equal(row.secondary_recommendation,null);
    assert.equal(row.system_prediction_accurate,null);
  }
  assert.equal((await request("?bet_id=667"))[0].system_prediction_accurate,true);
  assert.equal((await request()).find(row => row.bet_id === "664").primary_recommendation,"UNDER 4.5");
  console.log("Fixture migration, conflict gates, overlap/retry, original prediction and odds, independent selections, result immutability, historical exclusions, and deletion passed.");
} catch (error) {
  console.error(logs);
  throw error;
} finally {
  if (server.exitCode === null) {
    server.kill();
    await once(server,"exit");
  }
  await socket.stop();
  await db.close();
}
