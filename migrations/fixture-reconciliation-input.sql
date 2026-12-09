SELECT to_jsonb(r) AS snapshot,
  to_char(date,'YYYY-MM-DD') AS fixture_date,
  to_char(created_at,'YYYY-MM-DD"T"HH24:MI:SS.US') AS stored_at,
  lower(trim(regexp_replace(country, '[[:space:]]+', ' ', 'g'))) AS country_key,
  lower(trim(regexp_replace(league, '[[:space:]]+', ' ', 'g'))) AS league_key,
  lower(trim(regexp_replace(home_team, '[[:space:]]+', ' ', 'g'))) AS home_key,
  lower(trim(regexp_replace(away_team, '[[:space:]]+', ' ', 'g'))) AS away_key
FROM betslip_recommendations r
ORDER BY id;
