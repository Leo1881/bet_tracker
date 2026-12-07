-- Read-only preflight. Run before migrating recommendation storage.
BEGIN TRANSACTION READ ONLY;
-- Rows missing a reliable fixture identity must be resolved before migration.
SELECT id, bet_id, date, country, league, home_team, away_team
FROM betslip_recommendations
WHERE date IS NULL OR COALESCE(trim(country),'')='' OR COALESCE(trim(league),'')=''
 OR COALESCE(trim(home_team),'')='' OR COALESCE(trim(away_team),'')='';
-- Identify repeated fixtures, preserving every original record ID and betslip.
WITH normalized AS (
 SELECT *, lower(regexp_replace(trim(country),'[[:space:]]+',' ','g')) AS country_key,
 lower(regexp_replace(trim(league),'[[:space:]]+',' ','g')) AS league_key,
 lower(regexp_replace(trim(home_team),'[[:space:]]+',' ','g')) AS home_key,
 lower(regexp_replace(trim(away_team),'[[:space:]]+',' ','g')) AS away_key
 FROM betslip_recommendations
)
SELECT date,country_key,league_key,home_key,away_key,count(*) AS records,
 array_agg(id ORDER BY created_at NULLS LAST,id) AS original_ids,
 array_agg(DISTINCT bet_id) AS betslip_ids,
 count(DISTINCT jsonb_build_array(odds1,odds2,oddsx,primary_recommendation,primary_confidence,secondary_recommendation,secondary_confidence,tertiary_recommendation,tertiary_confidence,best_bet_recommendation,best_bet_confidence)) AS prediction_variants,
 count(DISTINCT jsonb_build_array(actual_home_score,actual_away_score)) FILTER (WHERE actual_home_score IS NOT NULL AND actual_away_score IS NOT NULL) AS score_variants
FROM normalized
GROUP BY date,country_key,league_key,home_key,away_key
HAVING count(*)>1
ORDER BY records DESC,date;
COMMIT;
