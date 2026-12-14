'use strict';

const db = require('../db');
const serialize = require('../utils/serialize');
const { notFound } = require('../errors');

async function list(req, res) {
  const { page, limit } = req.valid.query;

  const countResult = await db.query(
    'SELECT count(*) AS total FROM notifications WHERE user_id = $1',
    [req.user.id]
  );

  const { rows } = await db.query(
    `SELECT *
       FROM notifications
      WHERE user_id = $1
      ORDER BY created_at DESC, id DESC
      LIMIT $2 OFFSET $3`,
    [req.user.id, limit, (page - 1) * limit]
  );

  res.json({
    data: rows.map(serialize.notification),
    meta: serialize.pagination({ page, limit, total: countResult.rows[0].total }),
  });
}

async function unreadCount(req, res) {
  const { rows } = await db.query(
    'SELECT count(*) AS unread FROM notifications WHERE user_id = $1 AND read_at IS NULL',
    [req.user.id]
  );
  res.json({ data: { unread: Number(rows[0].unread) } });
}

async function markRead(req, res) {
  const id = Number(req.params.id);

  const updated = await db.query(
    `UPDATE notifications
        SET read_at = now()
      WHERE id = $1 AND user_id = $2 AND read_at IS NULL
      RETURNING id`,
    [id, req.user.id]
  );

  if (!updated.rowCount) {
    const exists = await db.query('SELECT 1 FROM notifications WHERE id = $1 AND user_id = $2', [
      id,
      req.user.id,
    ]);
    if (!exists.rowCount) throw notFound('الإشعار غير موجود', 'NOTIFICATION_NOT_FOUND');
  }

  res.json({ data: { id, read: true } });
}

async function readAll(req, res) {
  const { rowCount } = await db.query(
    'UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL',
    [req.user.id]
  );
  res.json({ data: { updated: rowCount } });
}

module.exports = { list, unreadCount, markRead, readAll };
