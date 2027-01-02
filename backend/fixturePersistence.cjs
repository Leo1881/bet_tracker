const predictionFields = ['team_category', 'odds1', 'odds2', 'oddsx', 'recommendation', 'confidence_score', 'reasoning', 'primary_recommendation', 'primary_confidence', 'primary_reasoning', 'secondary_recommendation', 'secondary_confidence', 'secondary_reasoning', 'tertiary_recommendation', 'tertiary_confidence', 'tertiary_reasoning', 'best_bet_recommendation', 'best_bet_confidence', 'best_bet_type', 'loss_rules_applied', 'model_score', 'risk_classification', 'evidence_classification', 'score_evidence', 'engine_version', 'market_odds', 'capture_kind'];
const numericFields = new Set([
  "odds1", "odds2", "oddsx", "confidence_score", "primary_confidence",
  "secondary_confidence", "tertiary_confidence", "best_bet_confidence",
  "model_score", "market_odds",
]);

function originalPrediction(row, generatedAt) {
  const prediction = {};
  for (const key of predictionFields) {
    let value = row[key];
    if (value == null || value === "") continue;
    if (numericFields.has(key)) {
      value = Number(value);
      if (!Number.isFinite(value)) continue;
    }
    prediction[key] = value;
  }
  if (generatedAt) prediction.recommendation_generated_at = generatedAt;
  return prediction;
}

const isVoid = value => /^(void|voided|postponed)$/i.test(String(value ?? "").trim());
const voidSQL = "lower(trim(coalesce(actual_result,''))) IN ('void','voided','postponed')";
const settlement = (prefix = "") => `(${voidSQL} OR (lower(trim(coalesce(actual_result,''))) IN
  ('win','won','loss','lost','lose','home win','away win','draw')
  AND ${prefix}actual_home_score IS NOT NULL AND ${prefix}actual_away_score IS NOT NULL))`;
const settledSQL = settlement();

// A confirmed selection on any slip can settle the shared fixture.
const confirmedFixture = `EXISTS (SELECT 1 FROM betslip_recommendations confirmed
  WHERE confirmed.fixture_id = f.id
    AND lower(trim(confirmed.actual_result)) IN ('win','won','loss','lost','lose','home win','away win','draw'))`;

const joinFixtures = (extra = "") => `SELECT r.*, ${extra} ${confirmedFixture} AS fixture_confirmed, f.original_prediction, f.reconciliation,
  to_char(f.fixture_date, 'YYYY-MM-DD') AS fixture_date_iso,
  f.actual_home_score AS fixture_home_score, f.actual_away_score AS fixture_away_score
  FROM betslip_recommendations r JOIN recommendation_fixtures f ON f.id = r.fixture_id`;

const fixtureJoin = joinFixtures();
// A repeat upload can share the exact same inputs with a different engine.
// Prefer the run recorded when this slip first acquired the fixture.
const betslipJoin = joinFixtures(`NOT ${settlement("r.")} AS slip_pending, (
  SELECT p.prediction FROM fixture_input_snapshots s
  JOIN fixture_prediction_runs p ON p.snapshot_id = s.id
  WHERE s.fixture_id = r.fixture_id AND p.bet_id = r.bet_id
  ORDER BY (p.generated_at = r.recommendation_generated_at) DESC NULLS LAST,
    p.saved_at, p.generated_at, p.snapshot_id
  LIMIT 1
) AS slip_prediction,`);

function projectBetslip({slip_prediction, ...row}) {
  // Legacy rows may store their picks inline or only on the shared fixture.
  const inline = row.primary_recommendation || row.recommendation;
  const prediction = slip_prediction ?? (inline
    ? originalPrediction(row, row.recommendation_generated_at)
    : row.original_prediction);
  return projectFixture({...row, original_prediction: prediction});
}

const liveFilter = `WHERE COALESCE(r.capture_kind, 'live') = 'live'
    AND COALESCE(f.original_prediction->>'capture_kind', 'live') = 'live'
    AND COALESCE((f.reconciliation->>'prospective_eligible')::boolean, true)`;

const prospectiveFixtures = `${fixtureJoin} ${liveFilter}`;
const accuracyFixtures = `${joinFixtures(`(
  SELECT p.diagnostics->'candidates' FROM fixture_input_snapshots s
  JOIN fixture_prediction_runs p ON p.snapshot_id = s.id
  WHERE s.fixture_id = r.fixture_id AND p.is_original
    AND COALESCE(f.original_prediction->>'primary_recommendation', f.original_prediction->>'recommendation') ILIKE 'avoid%'
  ORDER BY p.generated_at, p.snapshot_id LIMIT 1
) AS original_candidates,`)} ${liveFilter}`;

const settledProspective = `${prospectiveFixtures}
  AND NOT (${voidSQL}) AND ${confirmedFixture} AND f.actual_home_score IS NOT NULL AND f.actual_away_score IS NOT NULL
  ORDER BY r.id`;

function projectFixture({original_prediction, fixture_date_iso, fixture_home_score, fixture_away_score, ...row}) {
  const voided = isVoid(row.actual_result);
  const confirmed = row.fixture_confirmed ??
    /^(win|won|loss|lost|lose|home win|away win|draw)$/i.test(String(row.actual_result ?? "").trim());
  const {capture_kind, recommendation_generated_at, ...prediction} = original_prediction;
  return {
    ...row,
    ...Object.fromEntries(predictionFields.filter(key => key !== "capture_kind").map(key => [key, prediction[key] ?? null])),
    date: fixture_date_iso,
    original_capture_kind: capture_kind ?? null,
    original_recommendation_generated_at: recommendation_generated_at ?? null,
    actual_result: voided || confirmed ? row.actual_result : null,
    actual_home_score: !voided && confirmed ? fixture_home_score ?? row.actual_home_score : null,
    actual_away_score: !voided && confirmed ? fixture_away_score ?? row.actual_away_score : null,
  };
}

module.exports = {isVoid, voidSQL, settledSQL, accuracyFixtures, betslipJoin, projectBetslip, confirmedFixture, predictionFields, originalPrediction, fixtureJoin, prospectiveFixtures, settledProspective, projectFixture};
