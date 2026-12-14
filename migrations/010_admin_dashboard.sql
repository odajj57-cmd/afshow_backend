CREATE TABLE IF NOT EXISTS platform_settings (
  id integer PRIMARY KEY,
  platform_name text NOT NULL DEFAULT 'AFshow',
  support_phone text NOT NULL DEFAULT '',
  support_email text NOT NULL DEFAULT '',
  commission_percent numeric(5, 2) NOT NULL DEFAULT 0,
  maintenance_mode boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE platform_settings DROP CONSTRAINT IF EXISTS platform_settings_single_row;
ALTER TABLE platform_settings ADD CONSTRAINT platform_settings_single_row CHECK (id = 1);

INSERT INTO platform_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS platform_payout_account (
  id integer PRIMARY KEY,
  account_holder text NOT NULL DEFAULT '',
  bank_name text NOT NULL DEFAULT '',
  iban text NOT NULL DEFAULT '',
  balance numeric(12, 2) NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE platform_payout_account DROP CONSTRAINT IF EXISTS platform_payout_single_row;
ALTER TABLE platform_payout_account ADD CONSTRAINT platform_payout_single_row CHECK (id = 1);

INSERT INTO platform_payout_account (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS payout_transfers (
  id serial PRIMARY KEY,
  amount numeric(12, 2) NOT NULL,
  iban text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending',
  note text NOT NULL DEFAULT '',
  created_by integer REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS payout_transfers_created_idx ON payout_transfers (created_at DESC);

SELECT count(*) AS platform_settings FROM platform_settings;
