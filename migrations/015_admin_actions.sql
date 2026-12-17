CREATE TABLE IF NOT EXISTS admin_actions (
  id bigserial PRIMARY KEY,
  admin_id integer REFERENCES users(id) ON DELETE SET NULL,
  admin_phone text,
  action text NOT NULL,
  entity text NOT NULL,
  entity_id text,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  ip text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS admin_actions_created_idx ON admin_actions (created_at DESC);
CREATE INDEX IF NOT EXISTS admin_actions_entity_idx ON admin_actions (entity, entity_id);
CREATE INDEX IF NOT EXISTS admin_actions_admin_idx ON admin_actions (admin_id, created_at DESC);

SELECT count(*) AS admin_actions FROM admin_actions;
