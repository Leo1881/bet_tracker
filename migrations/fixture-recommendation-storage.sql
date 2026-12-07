-- Staging migration: retains the legacy table and every original row.
BEGIN;
LOCK TABLE betslip_recommendations IN SHARE ROW EXCLUSIVE MODE;
CREATE TABLE IF NOT EXISTS recommendation_fixtures (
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
CREATE TABLE IF NOT EXISTS recommendation_fixture_betslips (
 fixture_id BIGINT NOT NULL REFERENCES recommendation_fixtures(id),
 bet_id TEXT NOT NULL,
 original_row_id INTEGER NOT NULL,
 original_snapshot JSONB NOT NULL,
 PRIMARY KEY (fixture_id,original_row_id)
);
CREATE TEMP TABLE fixture_stage ON COMMIT DROP AS
SELECT r.*, lower(regexp_replace(trim(country),'[[:space:]]+',' ','g')) AS ck,
 lower(regexp_replace(trim(league),'[[:space:]]+',' ','g')) AS lk,
 lower(regexp_replace(trim(home_team),'[[:space:]]+',' ','g')) AS hk,
 lower(regexp_replace(trim(away_team),'[[:space:]]+',' ','g')) AS ak,
 to_jsonb(r) AS snapshot FROM betslip_recommendations r;
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM fixture_stage WHERE date IS NULL OR coalesce(ck,'')='' OR coalesce(lk,'')='' OR coalesce(hk,'')='' OR coalesce(ak,'')='') THEN
 RAISE EXCEPTION 'Missing fixture identity; run preflight and resolve before migration';
 END IF;
 IF EXISTS (SELECT 1 FROM fixture_stage WHERE actual_home_score IS NOT NULL AND actual_away_score IS NOT NULL GROUP BY date,ck,lk,hk,ak HAVING count(DISTINCT (actual_home_score,actual_away_score))>1) THEN
 RAISE EXCEPTION 'Conflicting fixture scores; resolve before migration';
 END IF;
END $$;
INSERT INTO recommendation_fixtures (fixture_date,country_key,league_key,home_key,away_key,original_prediction)
SELECT DISTINCT ON (date,ck,lk,hk,ak) date,ck,lk,hk,ak,snapshot
FROM fixture_stage ORDER BY date,ck,lk,hk,ak,created_at NULLS LAST,id
ON CONFLICT (fixture_date,country_key,league_key,home_key,away_key) DO NOTHING;
INSERT INTO recommendation_fixture_betslips (fixture_id,bet_id,original_row_id,original_snapshot)
SELECT f.id,s.bet_id,s.id,s.snapshot FROM fixture_stage s JOIN recommendation_fixtures f
ON (f.fixture_date,f.country_key,f.league_key,f.home_key,f.away_key)=(s.date,s.ck,s.lk,s.hk,s.ak)
ON CONFLICT DO NOTHING;
UPDATE recommendation_fixtures f SET actual_home_score=s.actual_home_score,actual_away_score=s.actual_away_score
FROM fixture_stage s WHERE (f.fixture_date,f.country_key,f.league_key,f.home_key,f.away_key)=(s.date,s.ck,s.lk,s.hk,s.ak)
AND s.actual_home_score IS NOT NULL AND s.actual_away_score IS NOT NULL
AND f.actual_home_score IS NULL AND f.actual_away_score IS NULL;
COMMIT;
