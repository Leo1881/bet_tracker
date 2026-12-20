// Only first live pre-match captures. Never replay or rewrite old recommendations.
const {confirmedFixture} = require("../backend/fixturePersistence.cjs");

async function report(client) {
  const {rows} = await client.query(`
    SELECT DISTINCT ON (f.id) f.id, to_char(f.fixture_date,'YYYY-MM-DD') AS date,
      concat(s.sheet3->>'HOME_TEAM',' vs ',s.sheet3->>'AWAY_TEAM') AS game,
      r.diagnostics->'avoidShadow'->'pick' AS pick,
      ${confirmedFixture} AS confirmed, f.actual_home_score AS h, f.actual_away_score AS a
    FROM fixture_prediction_runs r
    JOIN fixture_input_snapshots s ON s.id = r.snapshot_id
    JOIN recommendation_fixtures f ON f.id = s.fixture_id
    WHERE r.is_original AND r.prediction->>'primary_recommendation' = 'AVOID'
      AND r.prediction->>'capture_kind' = 'live'
      AND r.diagnostics->'avoidShadow'->>'version' = 'avoid-shadow-v1'
      AND (r.generated_at AT TIME ZONE 'Africa/Johannesburg')::date < f.fixture_date
      AND COALESCE((f.reconciliation->>'prospective_eligible')::boolean,true)
    ORDER BY f.id, r.generated_at, r.snapshot_id`);
  const picks = rows.filter(row => row.pick).map(({id,date,game,pick,confirmed,h,a}) => {
    const settled = confirmed && Number.isInteger(h) && Number.isInteger(a) && h >= 0 && a >= 0;
    const won = {"1X":h >= a, X2:a >= h, "12":h !== a}[pick.market];
    return {id,date,game,rule:pick.rule,market:pick.market,score:pick.score.toFixed(2),
      result: !settled ? "Pending" : won ? "Win" : "Loss"};
  });
  console.log("Shadow only | Original pre-match AVOIDs:", rows.length, "| Shadow picks:", picks.length);
  if (!picks.length) return;
  console.table(picks);
  console.table(["A","Restricted B","Combined"].map(rule => {
    const group = picks.filter(p => rule === "Combined" || p.rule === rule);
    const wins = group.filter(p => p.result === "Win").length;
    const losses = group.filter(p => p.result === "Loss").length;
    const settled = wins + losses;
    return {rule,wins,losses,pending:group.length-settled,
      accuracy:settled ? (100*wins/settled).toFixed(2)+"%" : "—"};
  }));
}

module.exports = report;
if (require.main === module) {
  require("dotenv").config();
  const {Client} = require("pg");
  const client = new Client({
    host: process.env.DB_HOST || "localhost", port: process.env.DB_PORT || 5432,
    database: process.env.DB_NAME || "bet_tracker", user: process.env.DB_USER || "postgres",
    password: process.env.DB_PASSWORD || "",
    ssl: process.env.DB_SSL === "true" ? {rejectUnauthorized:false} : false,
    options: "-c default_transaction_read_only=on",
  });
  client.connect().then(() => report(client)).catch(error => {
    console.error(error.message || error.code);
    process.exitCode = 1;
  }).finally(() => client.end());
}
