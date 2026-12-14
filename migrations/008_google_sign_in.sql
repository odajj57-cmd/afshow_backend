ALTER TABLE users ADD COLUMN IF NOT EXISTS google_subject text;

ALTER TABLE users ALTER COLUMN phone DROP NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS users_google_subject_key
  ON users (google_subject)
  WHERE google_subject IS NOT NULL;

SELECT count(*) AS users_with_google
  FROM users
 WHERE google_subject IS NOT NULL;
