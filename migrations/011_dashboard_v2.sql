ALTER TABLE platform_settings ADD COLUMN IF NOT EXISTS weekly_transfer_day integer NOT NULL DEFAULT 1;
ALTER TABLE platform_settings ADD COLUMN IF NOT EXISTS payments_mada boolean NOT NULL DEFAULT true;
ALTER TABLE platform_settings ADD COLUMN IF NOT EXISTS payments_cards boolean NOT NULL DEFAULT true;
ALTER TABLE platform_settings ADD COLUMN IF NOT EXISTS payments_apple_pay boolean NOT NULL DEFAULT true;
ALTER TABLE platform_settings ADD COLUMN IF NOT EXISTS payments_cash boolean NOT NULL DEFAULT true;
ALTER TABLE platform_settings ADD COLUMN IF NOT EXISTS notify_bookings boolean NOT NULL DEFAULT true;
ALTER TABLE platform_settings ADD COLUMN IF NOT EXISTS notify_payments boolean NOT NULL DEFAULT true;
ALTER TABLE platform_settings ADD COLUMN IF NOT EXISTS notify_messages boolean NOT NULL DEFAULT true;

ALTER TABLE payout_transfers ADD COLUMN IF NOT EXISTS provider_id integer REFERENCES providers(id) ON DELETE SET NULL;

ALTER TABLE categories ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

SELECT count(*) AS platform_settings FROM platform_settings;
