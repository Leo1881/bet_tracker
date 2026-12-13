CREATE TABLE IF NOT EXISTS fixture_input_snapshots (
  id bigserial PRIMARY KEY,
  fixture_id bigint NOT NULL REFERENCES recommendation_fixtures(id),
  input_hash text NOT NULL,
  sheet3 jsonb NOT NULL,
  UNIQUE (fixture_id, input_hash)
);
CREATE TABLE IF NOT EXISTS fixture_prediction_runs (
  snapshot_id bigint NOT NULL REFERENCES fixture_input_snapshots(id),
  bet_id text NOT NULL,
  generated_at timestamptz NOT NULL,
  saved_at timestamptz NOT NULL DEFAULT now(),
  is_original boolean NOT NULL,
  prediction jsonb NOT NULL,
  diagnostics jsonb NOT NULL,
  PRIMARY KEY (snapshot_id, bet_id, generated_at)
);
CREATE INDEX IF NOT EXISTS prediction_runs_slip ON fixture_prediction_runs(bet_id);
