CREATE TABLE IF NOT EXISTS service_favorites (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  service_id integer NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, service_id)
);

CREATE INDEX IF NOT EXISTS service_favorites_user_idx
  ON service_favorites (user_id, created_at DESC);

DO $$
BEGIN
  IF to_regclass('public.favorites') IS NULL THEN
    RETURN;
  END IF;

  INSERT INTO service_favorites (user_id, service_id)
  SELECT f.customer_id, s.id
    FROM favorites f
    JOIN services s ON s.provider_id = f.provider_id AND s.is_active
   WHERE (SELECT count(*) FROM services s2
           WHERE s2.provider_id = f.provider_id AND s2.is_active) = 1
  ON CONFLICT (user_id, service_id) DO NOTHING;
END
$$;

SELECT count(*) AS service_favorites FROM service_favorites;
