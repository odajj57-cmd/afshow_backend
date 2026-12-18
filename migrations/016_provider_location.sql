ALTER TABLE providers
  ADD COLUMN IF NOT EXISTS latitude numeric(9, 6),
  ADD COLUMN IF NOT EXISTS longitude numeric(9, 6);

CREATE INDEX IF NOT EXISTS providers_location_idx
  ON providers (latitude, longitude)
  WHERE latitude IS NOT NULL AND longitude IS NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'providers_latitude_range') THEN
    ALTER TABLE providers
      ADD CONSTRAINT providers_latitude_range
        CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90)),
      ADD CONSTRAINT providers_longitude_range
        CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180));
  END IF;
END $$;

SELECT count(*) FILTER (WHERE latitude IS NOT NULL AND longitude IS NOT NULL) AS providers_with_location,
       count(*) AS providers_total
  FROM providers;
