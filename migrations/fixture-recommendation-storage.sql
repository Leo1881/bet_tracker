-- Run only after reviewing preflight and taking a backup.
BEGIN;
LOCK TABLE betslip_recommendations IN ACCESS EXCLUSIVE MODE;
DO $$ BEGIN
  IF to_regclass('recommendation_fixtures') IS NOT NULL OR
     to_regclass('recommendation_fixture_betslips') IS NOT NULL THEN
    RAISE EXCEPTION 'Existing fixture migration objects; inspect before proceeding';
  END IF;
END $$;
CREATE FUNCTION recommendation_fixture_key(value text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT
AS $$ SELECT lower(trim(regexp_replace(value, '[[:space:]]+', ' ', 'g'))) $$;
CREATE TABLE recommendation_fixtures (
 id BIGSERIAL PRIMARY KEY,
 fixture_date DATE NOT NULL,
 country_key TEXT NOT NULL CHECK (country_key <> ''),
 league_key TEXT NOT NULL CHECK (league_key <> ''),
 home_key TEXT NOT NULL CHECK (home_key <> ''),
 away_key TEXT NOT NULL CHECK (away_key <> ''),
 original_prediction JSONB NOT NULL,
 actual_home_score INTEGER,
 actual_away_score INTEGER,
 UNIQUE (fixture_date,country_key,league_key,home_key,away_key)
);

CREATE TEMP TABLE fixture_stage ON COMMIT DROP AS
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
FROM betslip_recommendations r;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM fixture_stage WHERE date IS NULL OR NOT isfinite(date) OR coalesce(ck,'')='' OR coalesce(lk,'')=''
    OR coalesce(hk,'')='' OR coalesce(ak,'')='' OR trim(bet_id)='') THEN
    RAISE EXCEPTION 'Incomplete identities; review fixture preflight';
  END IF;
  IF EXISTS (SELECT 1 FROM fixture_stage GROUP BY date, ck, lk, hk, ak HAVING count(DISTINCT actual_home_score)>1 OR count(DISTINCT actual_away_score)>1
  OR min(actual_home_score)<0 OR min(actual_away_score)<0
  OR count(DISTINCT fixture_outcome)>1
  OR (min(fixture_outcome) <> min(score_outcome)) IS TRUE) THEN
    RAISE EXCEPTION 'Conflicting fixture scores; review fixture preflight';
  END IF;
  IF EXISTS (SELECT 1 FROM fixture_stage GROUP BY date, ck, lk, hk, ak HAVING count(DISTINCT prediction)>1) THEN
    RAISE EXCEPTION 'Ambiguous original predictions; review fixture preflight';
  END IF;
END $$;
INSERT INTO recommendation_fixtures
  (fixture_date,country_key,league_key,home_key,away_key,original_prediction,actual_home_score,actual_away_score)
SELECT date,ck,lk,hk,ak,
  (array_agg(prediction || jsonb_strip_nulls(jsonb_build_object(
    'recommendation_generated_at', to_jsonb(s)->'recommendation_generated_at'
  )) ORDER BY created_at NULLS LAST,id))[1],
  max(actual_home_score) FILTER (WHERE actual_away_score IS NOT NULL),
  max(actual_away_score) FILTER (WHERE actual_home_score IS NOT NULL)
FROM fixture_stage s GROUP BY date, ck, lk, hk, ak;

ALTER TABLE betslip_recommendations ADD COLUMN fixture_id bigint REFERENCES recommendation_fixtures(id);
UPDATE betslip_recommendations r SET fixture_id=f.id
FROM fixture_stage s JOIN recommendation_fixtures f
  ON (f.fixture_date,f.country_key,f.league_key,f.home_key,f.away_key)=(s.date,s.ck,s.lk,s.hk,s.ak)
WHERE r.id=s.id;
ALTER TABLE betslip_recommendations ALTER COLUMN fixture_id SET NOT NULL;
DROP INDEX IF EXISTS idx_betslip_rec_unique;
CREATE INDEX idx_betslip_rec_fixture_slip ON betslip_recommendations (fixture_id,bet_id);
COMMIT;
