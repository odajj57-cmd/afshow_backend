ALTER TABLE users
  ADD COLUMN IF NOT EXISTS failed_login_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS locked_until timestamptz,
  ADD COLUMN IF NOT EXISTS last_failed_login_at timestamptz;

CREATE INDEX IF NOT EXISTS users_locked_until_idx ON users (locked_until)
  WHERE locked_until IS NOT NULL;

UPDATE users
   SET failed_login_count = 0
 WHERE failed_login_count IS NULL;

SELECT count(*) FILTER (WHERE locked_until IS NOT NULL) AS locked_accounts,
       count(*) AS total_users
  FROM users;
