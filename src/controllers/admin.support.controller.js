'use strict';

const db = require('../db');
const serialize = require('../utils/serialize');
const { notifyUser } = require('../utils/notify');
const { notFound } = require('../errors');

const PREVIEW_LENGTH = 90;

function preview(text) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= PREVIEW_LENGTH) return clean;
  return `${clean.slice(0, PREVIEW_LENGTH)}...`;
}

async function findConversation(id) {
  const { rows } = await db.query(
    `SELECT c.*, u.name AS user_name, u.phone AS user_phone, u.role AS user_role,
            (SELECT count(*) FROM support_messages m
              WHERE m.conversation_id = c.id
                AND m.sender_role = 'user'
                AND m.read_at IS NULL) AS unread
       FROM support_conversations c
       JOIN users u ON u.id = c.user_id
      WHERE c.id = $1`,
    [id]
  );
  if (!rows[0]) throw notFound('المحادثة غير موجودة', 'CONVERSATION_NOT_FOUND');
  return rows[0];
}

async function listConversations(req, res) {
  const { page, limit } = req.valid.query;

  const countResult = await db.query('SELECT count(*) AS total FROM support_conversations');

  const { rows } = await db.query(
    `SELECT c.*, u.name AS user_name, u.phone AS user_phone, u.role AS user_role,
            last.body AS last_message_body,
            last.sender_role AS last_sender_role,
            (SELECT count(*) FROM support_messages m
              WHERE m.conversation_id = c.id
                AND m.sender_role = 'user'
                AND m.read_at IS NULL) AS unread
       FROM support_conversations c
       JOIN users u ON u.id = c.user_id
       LEFT JOIN LATERAL (
         SELECT m.body, m.sender_role
           FROM support_messages m
          WHERE m.conversation_id = c.id
          ORDER BY m.id DESC
          LIMIT 1
       ) last ON true
      ORDER BY c.last_message_at DESC NULLS LAST, c.id DESC
      LIMIT $1 OFFSET $2`,
    [limit, (page - 1) * limit]
  );

  res.json({
    data: rows.map(serialize.supportConversation),
    meta: serialize.pagination({ page, limit, total: countResult.rows[0].total }),
  });
}

async function conversationDetail(req, res) {
  const conversation = await findConversation(Number(req.params.id));
  res.json({ data: serialize.supportConversation(conversation) });
}

async function listMessages(req, res) {
  const conversationId = Number(req.params.id);
  const { page, limit } = req.valid.query;

  await findConversation(conversationId);

  const countResult = await db.query(
    'SELECT count(*) AS total FROM support_messages WHERE conversation_id = $1',
    [conversationId]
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
    [conversationId, limit, (page - 1) * limit]
  );

  res.json({
    data: rows.map(serialize.supportMessage),
    meta: serialize.pagination({ page, limit, total: countResult.rows[0].total }),
  });
}

async function reply(req, res) {
  const conversationId = Number(req.params.id);
  const { body } = req.body;

  const conversation = await findConversation(conversationId);

  const created = await db.query(
    `INSERT INTO support_messages (conversation_id, sender_role, sender_id, body)
     VALUES ($1, 'admin', $2, $3)
     RETURNING *`,
    [conversationId, req.user.id, body]
  );
  const message = created.rows[0];

  await db.query(
    'UPDATE support_conversations SET last_message_at = $1, updated_at = now() WHERE id = $2',
    [message.created_at, conversationId]
  );

  await notifyUser(db, {
    userId: conversation.user_id,
    type: 'support_reply',
    title: 'رد جديد من الدعم',
    body: preview(body),
    data: { conversation_id: conversationId },
  });

  res.status(201).json({ data: serialize.supportMessage(message) });
}

async function markRead(req, res) {
  const conversationId = Number(req.params.id);

  await findConversation(conversationId);

  const { rowCount } = await db.query(
    `UPDATE support_messages
        SET read_at = now()
      WHERE conversation_id = $1
        AND sender_role = 'user'
        AND read_at IS NULL`,
    [conversationId]
  );

  res.json({ data: { conversation_id: conversationId, updated: rowCount } });
}

module.exports = { listConversations, conversationDetail, listMessages, reply, markRead };
