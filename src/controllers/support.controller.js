'use strict';

const db = require('../db');
const serialize = require('../utils/serialize');
const { notifyAdmins } = require('../utils/notify');

const PREVIEW_LENGTH = 90;

function preview(text) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= PREVIEW_LENGTH) return clean;
  return `${clean.slice(0, PREVIEW_LENGTH)}...`;
}

async function ensureConversation(userId) {
  const existing = await db.query('SELECT * FROM support_conversations WHERE user_id = $1', [userId]);
  if (existing.rows[0]) return existing.rows[0];

  const inserted = await db.query(
    `INSERT INTO support_conversations (user_id)
     VALUES ($1)
     ON CONFLICT (user_id) DO NOTHING
     RETURNING *`,
    [userId]
  );
  if (inserted.rows[0]) return inserted.rows[0];

  const again = await db.query('SELECT * FROM support_conversations WHERE user_id = $1', [userId]);
  return again.rows[0];
}

async function unreadForUser(conversationId) {
  const { rows } = await db.query(
    `SELECT count(*) AS unread
       FROM support_messages
      WHERE conversation_id = $1
        AND sender_role = 'admin'
        AND read_at IS NULL`,
    [conversationId]
  );
  return Number(rows[0].unread);
}

async function open(req, res) {
  const conversation = await ensureConversation(req.user.id);
  const unread = await unreadForUser(conversation.id);

  res.json({
    data: {
      conversation: serialize.supportConversation({
        ...conversation,
        user_name: req.user.name,
        user_phone: req.user.phone,
        user_role: req.user.role,
      }),
      unread,
    },
  });
}

async function listMessages(req, res) {
  const { page, limit } = req.valid.query;
  const conversation = await ensureConversation(req.user.id);

  const countResult = await db.query(
    'SELECT count(*) AS total FROM support_messages WHERE conversation_id = $1',
    [conversation.id]
  );

  const { rows } = await db.query(
    `SELECT *
       FROM (
         SELECT id, conversation_id, sender_role, body, read_at, created_at
           FROM support_messages
          WHERE conversation_id = $1
          ORDER BY id DESC
          LIMIT $2 OFFSET $3
       ) latest
      ORDER BY id ASC`,
    [conversation.id, limit, (page - 1) * limit]
  );

  res.json({
    data: rows.map(serialize.supportMessage),
    meta: serialize.pagination({ page, limit, total: countResult.rows[0].total }),
  });
}

async function send(req, res) {
  const { body } = req.body;
  const conversation = await ensureConversation(req.user.id);

  const created = await db.query(
    `INSERT INTO support_messages (conversation_id, sender_role, sender_id, body)
     VALUES ($1, 'user', $2, $3)
     RETURNING *`,
    [conversation.id, req.user.id, body]
  );
  const message = created.rows[0];

  await db.query(
    'UPDATE support_conversations SET last_message_at = $1, updated_at = now() WHERE id = $2',
    [message.created_at, conversation.id]
  );

  await notifyAdmins(db, {
    type: 'support_message',
    title: 'رسالة جديدة في الدعم',
    body: `${req.user.name}: ${preview(body)}`,
    data: { conversation_id: conversation.id, user_id: req.user.id },
  });

  res.status(201).json({ data: serialize.supportMessage(message) });
}

async function markRead(req, res) {
  const conversation = await ensureConversation(req.user.id);

  const { rowCount } = await db.query(
    `UPDATE support_messages
        SET read_at = now()
      WHERE conversation_id = $1
        AND sender_role = 'admin'
        AND read_at IS NULL`,
    [conversation.id]
  );

  res.json({ data: { conversation_id: conversation.id, updated: rowCount } });
}

module.exports = { open, listMessages, send, markRead };
