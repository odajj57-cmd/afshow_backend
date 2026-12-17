'use strict';

const db = require('../db');

async function logAdminAction(req, { action, entity, entityId = null, detail = null }) {
  try {
    await db.query(
      `INSERT INTO admin_actions (admin_id, admin_phone, action, entity, entity_id, detail, ip, user_agent)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8)`,
      [
        req.user ? req.user.id : null,
        req.user ? req.user.phone || null : null,
        String(action),
        String(entity),
        entityId === null || entityId === undefined ? null : String(entityId),
        JSON.stringify(detail || {}),
        req.ip || null,
        (req.get('user-agent') || '').slice(0, 400),
      ]
    );
  } catch (error) {
    console.error('[admin-log] فشل تسجيل إجراء المدير:', error.message);
  }
}

module.exports = { logAdminAction };
