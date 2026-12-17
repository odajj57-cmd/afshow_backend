CREATE TABLE IF NOT EXISTS auth_throttle (
  key text PRIMARY KEY,
  hits integer NOT NULL DEFAULT 0,
  window_start timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS auth_throttle_window_idx ON auth_throttle (window_start);

SELECT count(*) AS auth_throttle FROM auth_throttle;
