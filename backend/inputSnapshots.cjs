const {createHash} = require("node:crypto");
const schema = require("node:fs").readFileSync(require.resolve("../migrations/input-snapshots.sql"), "utf8");
const {originalPrediction} = require("./fixturePersistence.cjs");

async function saveSnapshot(client, fixtureId, row, generatedAt, original) {
  const {input, ...diagnostics} = row.snapshot;
  // The slip and spreadsheet row number are not attributes of the match.
  const sheet = Object.fromEntries(Object.keys(input).sort()
    .filter(key => key && key !== "BET_ID" && key !== "id")
    .map(key => [key, key === "DATE" ? row.date : input[key]]));
  const hash = createHash("sha256").update(JSON.stringify(sheet)).digest("hex");
  const added = await client.query(
    `INSERT INTO fixture_input_snapshots(fixture_id,input_hash,sheet3)
     VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id`, [fixtureId, hash, sheet]);
  const snapshot = added.rows[0] ?? (await client.query(
    "SELECT id FROM fixture_input_snapshots WHERE fixture_id=$1 AND input_hash=$2", [fixtureId, hash])).rows[0];
  await client.query(
    `INSERT INTO fixture_prediction_runs(snapshot_id,bet_id,generated_at,is_original,prediction,diagnostics)
     VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING`,
    [snapshot.id, input.BET_ID, generatedAt, original, originalPrediction(row, generatedAt), diagnostics]);
  return added.rowCount;
}

module.exports = {schema, saveSnapshot};
