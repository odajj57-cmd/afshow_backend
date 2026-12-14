'use strict';

async function notifyUser(runner, { userId, type, title, body, data }) {
  if (!userId || !type || !title) return;
  await runner.query(
    `INSERT INTO notifications (user_id, type, title, body, data)
     VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [userId, type, title, body || '', JSON.stringify(data || {})]
  );
}

async function notifyAdmins(runner, { type, title, body, data }) {
  if (!type || !title) return;
  await runner.query(
    `INSERT INTO notifications (user_id, type, title, body, data)
     SELECT u.id, $1, $2, $3, $4::jsonb
       FROM users u
      WHERE u.role = 'admin' AND u.is_active`,
    [type, title, body || '', JSON.stringify(data || {})]
  );
}

module.exports = { notifyUser, notifyAdmins };
