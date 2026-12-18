DROP INDEX IF EXISTS users_location_idx;

ALTER TABLE users
  DROP CONSTRAINT IF EXISTS users_latitude_range,
  DROP CONSTRAINT IF EXISTS users_longitude_range;

ALTER TABLE users
  DROP COLUMN IF EXISTS latitude,
  DROP COLUMN IF EXISTS longitude;

SELECT column_name
  FROM information_schema.columns
 WHERE table_name = 'users' AND column_name IN ('latitude', 'longitude');
