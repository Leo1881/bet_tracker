-- Inspect legacy rows without changing schema or data.
-- Ambiguous groups here are raw disagreement counts. The RS17 preview reports
-- reviewed source candidates and separately identifies unresolved blockers.
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT to_regclass('recommendation_fixtures') AS existing_fixture_table,
       to_regclass('recommendation_fixture_betslips') AS provisional_link_table;
WITH stage AS (
SELECT r.*, lower(trim(regexp_replace(country, '[[:space:]]+', ' ', 'g'))) AS ck,
  lower(trim(regexp_replace(league, '[[:space:]]+', ' ', 'g'))) AS lk,
  lower(trim(regexp_replace(home_team, '[[:space:]]+', ' ', 'g'))) AS hk,
  lower(trim(regexp_replace(away_team, '[[:space:]]+', ' ', 'g'))) AS ak,
  CASE lower(trim(actual_result))
    WHEN 'home win' THEN 'home' WHEN 'away win' THEN 'away' WHEN 'draw' THEN 'draw'
  END AS fixture_outcome,
  CASE WHEN actual_home_score IS NOT NULL AND actual_away_score IS NOT NULL THEN
    CASE WHEN actual_home_score > actual_away_score THEN 'home'
         WHEN actual_home_score < actual_away_score THEN 'away' ELSE 'draw' END
  END AS score_outcome,
  COALESCE((SELECT jsonb_object_agg(key, value) FROM jsonb_each(jsonb_strip_nulls(to_jsonb(r)))
    WHERE key IN ('odds1', 'odds2', 'oddsx', 'recommendation', 'confidence_score', 'reasoning', 'primary_recommendation', 'primary_confidence', 'primary_reasoning', 'secondary_recommendation', 'secondary_confidence', 'secondary_reasoning', 'tertiary_recommendation', 'tertiary_confidence', 'tertiary_reasoning', 'best_bet_recommendation', 'best_bet_confidence', 'best_bet_type', 'loss_rules_applied', 'model_score', 'risk_classification', 'evidence_classification', 'score_evidence', 'engine_version', 'market_odds', 'capture_kind')), '{}'::jsonb) AS prediction
FROM betslip_recommendations r
), groups AS (
  SELECT date, ck, lk, hk, ak, count(*) AS rows, count(DISTINCT bet_id) AS slips,
    array_agg(id ORDER BY id) AS legacy_row_ids,
    count(DISTINCT prediction) AS prediction_variants,
    (count(DISTINCT actual_home_score)>1 OR count(DISTINCT actual_away_score)>1
  OR min(actual_home_score)<0 OR min(actual_away_score)<0
  OR count(DISTINCT fixture_outcome)>1
  OR (min(fixture_outcome) <> min(score_outcome)) IS TRUE) AS conflicting_scores
  FROM stage WHERE NOT (date IS NULL OR NOT isfinite(date) OR coalesce(ck,'')='' OR coalesce(lk,'')=''
    OR coalesce(hk,'')='' OR coalesce(ak,'')='' OR trim(bet_id)='') GROUP BY date, ck, lk, hk, ak
)
SELECT
  (SELECT count(*) FROM stage) AS legacy_rows,
  (SELECT count(*) FROM stage WHERE date IS NULL OR NOT isfinite(date) OR coalesce(ck,'')='' OR coalesce(lk,'')=''
    OR coalesce(hk,'')='' OR coalesce(ak,'')='' OR trim(bet_id)='') AS incomplete_rows,
  (SELECT count(*) FROM groups) AS canonical_fixtures,
  (SELECT coalesce(sum(rows),0) FROM groups) AS preserved_association_rows,
  (SELECT coalesce(sum(slips),0) FROM groups) AS distinct_fixture_slip_pairs,
  (SELECT count(*) FROM groups WHERE rows>1) AS duplicate_fixture_groups,
  (SELECT count(*) FROM groups WHERE prediction_variants>1) AS ambiguous_prediction_groups,
  (SELECT count(*) FROM groups WHERE conflicting_scores) AS conflicting_score_groups,
  (SELECT array_agg(id ORDER BY id) FROM stage WHERE date IS NULL OR NOT isfinite(date) OR coalesce(ck,'')='' OR coalesce(lk,'')=''
    OR coalesce(hk,'')='' OR coalesce(ak,'')='' OR trim(bet_id)='') AS incomplete_row_ids;
WITH stage AS (
SELECT r.*, lower(trim(regexp_replace(country, '[[:space:]]+', ' ', 'g'))) AS ck,
  lower(trim(regexp_replace(league, '[[:space:]]+', ' ', 'g'))) AS lk,
  lower(trim(regexp_replace(home_team, '[[:space:]]+', ' ', 'g'))) AS hk,
  lower(trim(regexp_replace(away_team, '[[:space:]]+', ' ', 'g'))) AS ak,
  CASE lower(trim(actual_result))
    WHEN 'home win' THEN 'home' WHEN 'away win' THEN 'away' WHEN 'draw' THEN 'draw'
  END AS fixture_outcome,
  CASE WHEN actual_home_score IS NOT NULL AND actual_away_score IS NOT NULL THEN
    CASE WHEN actual_home_score > actual_away_score THEN 'home'
         WHEN actual_home_score < actual_away_score THEN 'away' ELSE 'draw' END
  END AS score_outcome,
  COALESCE((SELECT jsonb_object_agg(key, value) FROM jsonb_each(jsonb_strip_nulls(to_jsonb(r)))
    WHERE key IN ('odds1', 'odds2', 'oddsx', 'recommendation', 'confidence_score', 'reasoning', 'primary_recommendation', 'primary_confidence', 'primary_reasoning', 'secondary_recommendation', 'secondary_confidence', 'secondary_reasoning', 'tertiary_recommendation', 'tertiary_confidence', 'tertiary_reasoning', 'best_bet_recommendation', 'best_bet_confidence', 'best_bet_type', 'loss_rules_applied', 'model_score', 'risk_classification', 'evidence_classification', 'score_evidence', 'engine_version', 'market_odds', 'capture_kind')), '{}'::jsonb) AS prediction
FROM betslip_recommendations r
)
SELECT date, ck, lk, hk, ak, array_agg(id ORDER BY id) AS legacy_row_ids,
  count(DISTINCT bet_id) AS distinct_slips, count(DISTINCT prediction) AS prediction_variants,
  (count(DISTINCT actual_home_score)>1 OR count(DISTINCT actual_away_score)>1
  OR min(actual_home_score)<0 OR min(actual_away_score)<0
  OR count(DISTINCT fixture_outcome)>1
  OR (min(fixture_outcome) <> min(score_outcome)) IS TRUE) AS conflicting_scores
FROM stage WHERE NOT (date IS NULL OR NOT isfinite(date) OR coalesce(ck,'')='' OR coalesce(lk,'')=''
    OR coalesce(hk,'')='' OR coalesce(ak,'')='' OR trim(bet_id)='')
GROUP BY date, ck, lk, hk, ak HAVING count(*)>1 OR (count(DISTINCT actual_home_score)>1 OR count(DISTINCT actual_away_score)>1
  OR min(actual_home_score)<0 OR min(actual_away_score)<0
  OR count(DISTINCT fixture_outcome)>1
  OR (min(fixture_outcome) <> min(score_outcome)) IS TRUE)
ORDER BY date, ck, lk, hk, ak;
COMMIT;
