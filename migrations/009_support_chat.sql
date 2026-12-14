CREATE TABLE IF NOT EXISTS support_conversations (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_message_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS support_conversations_user_idx
  ON support_conversations (user_id);

CREATE INDEX IF NOT EXISTS support_conversations_activity_idx
  ON support_conversations (last_message_at DESC NULLS LAST);

CREATE TABLE IF NOT EXISTS support_messages (
  id serial PRIMARY KEY,
  conversation_id integer NOT NULL REFERENCES support_conversations(id) ON DELETE CASCADE,
  sender_role text NOT NULL,
  sender_id integer REFERENCES users(id) ON DELETE SET NULL,
  body text NOT NULL,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS support_messages_conversation_idx
  ON support_messages (conversation_id, id);

CREATE INDEX IF NOT EXISTS support_messages_unread_idx
  ON support_messages (conversation_id)
  WHERE read_at IS NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'support_messages_sender_role_check'
  ) THEN
    ALTER TABLE support_messages
      ADD CONSTRAINT support_messages_sender_role_check
      CHECK (sender_role IN ('user', 'admin'));
  END IF;
END
$$;

SELECT count(*) AS support_conversations FROM support_conversations;
