import { registerHooks } from "node:module";

// Use the same extensionless imports as the React app.
const source = new URL("../src/", import.meta.url).href;
registerHooks({
  resolve(specifier, context, nextResolve) {
    const needsExtension = specifier.startsWith(".") && context.parentURL?.startsWith(source) &&
      !/\.[a-z]+$/i.test(specifier);
    const result = nextResolve(needsExtension ? specifier + ".js" : specifier, context);
    return result.url.startsWith(source) ? {...result, format: "module"} : result;
  },
});
import "dotenv/config";
import pg from "pg";
import sheets from "../backend/googleSheets.cjs";

const {importSheetsFixtureGrid} = await import("../src/utils/sheetsFixtureImport.js");
const {categoryLabels,teamCategory} = await import("../src/utils/teamCategory.js");
const {normalizeFixtureDate} = await import("../src/utils/fixtureDate.js");
const {buildHistoricalMatchHistory,fixtureKey} = await import("../src/services/historicalMatchService.js");
const {evaluateBaseline,evaluateFixtureRecommendations} = await import("../src/services/recommendationEngineService.js");
const {evaluateRecommendationOutcome} = await import("../src/services/recommendationOutcomeService.js");

async function load() {
  const rows = importSheetsFixtureGrid(await sheets.readSheet("Sheet1"));
  const client = new pg.Client({
    host:process.env.DB_HOST || "localhost", port:process.env.DB_PORT || 5432,
    database:process.env.DB_NAME || "bet_tracker", user:process.env.DB_USER || "postgres",
    password:process.env.DB_PASSWORD || "",
    ssl:process.env.DB_SSL === "true" ? {rejectUnauthorized:false} : false,
    options:"-c default_transaction_read_only=on",
  });
  await client.connect();
  try {
    const {rows:runs} = await client.query(`
      SELECT DISTINCT ON (f.id) f.id, s.sheet3, r.bet_id,
        to_char(f.fixture_date,'YYYY-MM-DD') AS date,
        to_char(r.generated_at AT TIME ZONE 'Africa/Johannesburg','YYYY-MM-DD') AS cutoff,
        r.diagnostics->'effectiveForm' AS form, r.diagnostics->>'upstream' AS upstream
      FROM fixture_prediction_runs r
      JOIN fixture_input_snapshots s ON s.id=r.snapshot_id
      JOIN recommendation_fixtures f ON f.id=s.fixture_id
      WHERE r.is_original AND coalesce(r.prediction->>'capture_kind','live')='live'
        AND (r.generated_at AT TIME ZONE 'Africa/Johannesburg')::date < f.fixture_date
        AND coalesce((f.reconciliation->>'prospective_eligible')::boolean,true)
      ORDER BY f.id, r.generated_at, r.snapshot_id`);
    return {rows,runs};
  } finally {
    await client.end();
  }
}

function compare({rows,runs}) {
  // Resolve legacy snapshots only by unambiguous fixture identity, never score.
  const categories = new Map();
  const identity = row => fixtureKey({...row,TEAM_CATEGORY:null});
  for (const row of rows) {
    const key = identity(row);
    const category = teamCategory(row.TEAM_CATEGORY);
    if (!key || !category) continue;
    if (!categories.has(key)) categories.set(key,new Set());
    categories.get(key).add(category);
  }
  if (!categories.size) throw Error("No classified Sheet1 fixtures available");
  const {matches} = buildHistoricalMatchHistory(rows.map(categoryLabels));
  const results = new Map(matches.map(m => [fixtureKey(m),m]));
  const changes = [];
  let skipped=0, pending=0, saved=0, lost=0, avoidedWins=0, avoidedLosses=0;
  const totals = ["Current v4","Hybrid 10 without Under"].map(engine =>
    ({engine,wins:0,losses:0,avoid:0}));
  for (const run of runs) {
    const input = {...run.sheet3,BET_ID:run.bet_id,DATE:run.date};
    const options = categories.get(identity(input));
    const category = teamCategory(input.TEAM_CATEGORY) || (options?.size === 1 && [...options][0]);
    if (!category || !normalizeFixtureDate(input.DATE)) { skipped++; continue; }
    const bet = categoryLabels({...input,...run.form,TEAM_CATEGORY:category,recommendation:run.upstream});
    const history = matches.filter(m => m.normalizedDate < run.cutoff);
    const baseline = evaluateBaseline(history,bet,undefined,run.cutoff);
    const hybrid = evaluateFixtureRecommendations(history,bet,undefined,run.cutoff);
    const result = results.get(fixtureKey(bet));
    const original = baseline.best.recommendation.bet;
    const pick = hybrid.best.recommendation.bet;
    const grade = name => result ? evaluateRecommendationOutcome(name,result) : null;
    const a = grade(original), b = grade(pick);
    if (original !== pick) changes.push({id:run.id, game:bet.HOME_TEAM+" vs "+bet.AWAY_TEAM,
      original,pick, before:a, after:b});
    if (!result) { pending++; continue; }
    if ((a === null && original !== "AVOID") || (b === null && pick !== "AVOID")) {
      skipped++;
      continue;
    }
    [a,b].forEach((value,index) => {
      totals[index][value === null ? "avoid" : value ? "wins" : "losses"]++;
    });
    if (a === false && b === true) saved++;
    if (a === true && b === false) lost++;
    if (a === true && b === null) avoidedWins++;
    if (a === false && b === null) avoidedLosses++;
  }
  console.log("Original pre-match snapshots",runs.length,{skipped,pending,saved,lost,avoidedWins,avoidedLosses});
  const percent = (n,total) => total ? (100*n/total).toFixed(2)+"%" : "—";
  console.table(totals.map(row => {
    const evaluated = row.wins + row.losses;
    return {...row,evaluated,accuracy:percent(row.wins,evaluated),coverage:percent(evaluated,evaluated+row.avoid)};
  }));
  if (changes.length) console.table(changes);
}

try {
  compare(await load());
} catch (error) {
  console.error(error.message || error.code);
  process.exitCode = 1;
}
