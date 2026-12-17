CREATE TABLE IF NOT EXISTS phone_verifications (
  id serial PRIMARY KEY,
  phone text NOT NULL,
  code_hash text NOT NULL,
  purpose text NOT NULL DEFAULT 'login',
  ip text NOT NULL DEFAULT '',
  attempts integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE phone_verifications ADD COLUMN IF NOT EXISTS ip text NOT NULL DEFAULT '';

ALTER TABLE phone_verifications DROP CONSTRAINT IF EXISTS phone_verifications_purpose_check;
ALTER TABLE phone_verifications ADD CONSTRAINT phone_verifications_purpose_check
  CHECK (purpose IN ('login', 'register'));

CREATE INDEX IF NOT EXISTS phone_verifications_phone_idx
  ON phone_verifications (phone, created_at DESC);

CREATE INDEX IF NOT EXISTS phone_verifications_ip_idx
  ON phone_verifications (ip, created_at DESC);

CREATE INDEX IF NOT EXISTS phone_verifications_open_idx
  ON phone_verifications (phone, purpose, created_at DESC)
  WHERE consumed_at IS NULL;

SELECT count(*) AS phone_verifications FROM phone_verifications;
