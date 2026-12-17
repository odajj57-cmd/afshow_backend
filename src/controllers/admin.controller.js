'use strict';

const db = require('../db');
const serialize = require('../utils/serialize');
const { notFound, ApiError } = require('../errors');
const { logAdminAction } = require('../utils/adminLog');

async function listApplications(req, res) {
  const { status, q, page, limit } = req.valid.query;

  const params = [];
  const where = [];

  if (status) {
    params.push(status);
    where.push(`p.status = $${params.length}`);
  }
  if (q) {
    params.push(`%${q}%`);
    where.push(
      `(p.business_name ILIKE $${params.length} OR u.name ILIKE $${params.length} OR u.phone ILIKE $${params.length})`
    );
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const countResult = await db.query(
    `SELECT count(*) AS total
       FROM providers p
       JOIN users u ON u.id = p.user_id
       ${whereSql}`,
    params
  );

  const { rows } = await db.query(
    `SELECT p.*, c.name AS category_name, u.name AS owner_name, u.phone, u.email,
            ${serialize.AVATAR_SQL},
            (SELECT count(*) FROM provider_documents d WHERE d.provider_id = p.id) AS documents_count,
            (SELECT count(*) FROM services s WHERE s.provider_id = p.id) AS services_count,
            (SELECT count(*) FROM services s WHERE s.provider_id = p.id AND s.is_active) AS active_services_count
       FROM providers p
       JOIN users u ON u.id = p.user_id
       LEFT JOIN categories c ON c.id = p.category_id
       ${whereSql}
      ORDER BY (p.status = 'pending') DESC, p.created_at ASC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, (page - 1) * limit]
  );

  res.json({
    data: rows.map((row) => ({
      ...serialize.providerSelf(row),
      documents_count: row.documents_count,
      services_count: Number(row.services_count || 0),
      active_services_count: Number(row.active_services_count || 0),
    })),
    meta: serialize.pagination({ page, limit, total: countResult.rows[0].total }),
  });
}

async function applicationDetail(req, res) {
  const providerId = Number(req.params.id);

  const { rows } = await db.query(
    `SELECT p.*, c.name AS category_name, u.name AS owner_name, u.phone, u.email,
            ${serialize.AVATAR_SQL}
       FROM providers p
       JOIN users u ON u.id = p.user_id
       LEFT JOIN categories c ON c.id = p.category_id
      WHERE p.id = $1`,
    [providerId]
  );
  if (!rows[0]) throw notFound('مقدم الخدمة غير موجود', 'PROVIDER_NOT_FOUND');

  const [documents, services, hours] = await Promise.all([
    db.query('SELECT * FROM provider_documents WHERE provider_id = $1 ORDER BY created_at', [providerId]),
    db.query('SELECT * FROM services WHERE provider_id = $1 ORDER BY created_at DESC', [providerId]),
    db.query('SELECT * FROM working_hours WHERE provider_id = $1 ORDER BY weekday, start_time', [
      providerId,
    ]),
  ]);

  res.json({
    data: {
      provider: serialize.providerSelf(rows[0]),
      documents: documents.rows.map(serialize.document),
      services: services.rows.map(serialize.service),
      working_hours: hours.rows.map(serialize.workingHour),
    },
  });
}

async function decide(req, res, status, reason) {
  const providerId = Number(req.params.id);

  const { rows } = await db.query('SELECT id FROM providers WHERE id = $1', [providerId]);
  if (!rows[0]) throw notFound('مقدم الخدمة غير موجود', 'PROVIDER_NOT_FOUND');

  const updated = await db.query(
    `UPDATE providers
        SET status = $1, rejection_reason = $2, reviewed_by = $3, reviewed_at = now(), updated_at = now()
      WHERE id = $4
      RETURNING *`,
    [status, reason, req.user.id, providerId]
  );

  const provider = updated.rows[0];

  await logAdminAction(req, {
    action: status === 'approved' ? 'provider.approve' : 'provider.reject',
    entity: 'provider',
    entityId: providerId,
    detail: { status, reason: reason || null, business_name: provider.business_name },
  });

  res.json({
    data: {
      provider: {
        id: provider.id,
        business_name: provider.business_name,
        status: provider.status,
        rejection_reason: provider.rejection_reason,
        reviewed_at: provider.reviewed_at,
      },
    },
  });
}

async function approveProvider(req, res) {
  await decide(req, res, 'approved', null);
}

async function rejectProvider(req, res) {
  await decide(req, res, 'rejected', req.body.reason);
}

async function listBookings(req, res) {
  const { status, provider_id: providerId, customer_id: customerId, from, to, page, limit } = req.valid.query;

  const params = [];
  const where = [];

  if (status) {
    params.push(status);
    where.push(`b.status = $${params.length}`);
  }
  if (providerId) {
    params.push(providerId);
    where.push(`b.provider_id = $${params.length}`);
  }
  if (customerId) {
    params.push(customerId);
    where.push(`b.customer_id = $${params.length}`);
  }
  if (from) {
    params.push(from);
    where.push(`b.scheduled_at::date >= $${params.length}::date`);
  }
  if (to) {
    params.push(to);
    where.push(`b.scheduled_at::date <= $${params.length}::date`);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const countResult = await db.query(`SELECT count(*) AS total FROM bookings b ${whereSql}`, params);

  const { rows } = await db.query(
    `SELECT b.*, p.business_name,
            u.name AS customer_name, u.phone AS customer_phone,
            s.name AS service_name, s.price, s.duration_minutes,
            EXISTS (SELECT 1 FROM reviews r WHERE r.booking_id = b.id) AS has_review
       FROM bookings b
       JOIN providers p ON p.id = b.provider_id
       LEFT JOIN users u ON u.id = b.customer_id
       LEFT JOIN services s ON s.id = b.service_id
       ${whereSql}
      ORDER BY b.created_at DESC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, (page - 1) * limit]
  );

  res.json({
    data: rows.map(serialize.booking),
    meta: serialize.pagination({ page, limit, total: countResult.rows[0].total }),
  });
}

async function stats(req, res) {
  const [providers, users, bookings] = await Promise.all([
    db.query('SELECT status, count(*) AS count FROM providers GROUP BY status'),
    db.query('SELECT role, count(*) AS count FROM users GROUP BY role'),
    db.query('SELECT status, count(*) AS count FROM bookings GROUP BY status'),
  ]);

  const toObject = (rows) =>
    rows.reduce((acc, row) => ({ ...acc, [row.status || row.role]: row.count }), {});

  res.json({
    data: {
      providers: toObject(providers.rows),
      users: toObject(users.rows),
      bookings: toObject(bookings.rows),
    },
  });
}

async function listUsers(req, res) {
  const { rows } = await db.query(
    `SELECT id, role, name, phone, email, is_active, created_at
       FROM users
      ORDER BY created_at DESC`
  );

  res.json({
    data: rows.map((row) => ({ ...serialize.user(row), is_active: row.is_active })),
  });
}

async function setUserStatus(req, res) {
  const userId = Number(req.params.id);
  const { is_active: isActive } = req.body;

  const { rows } = await db.query(
    `UPDATE users SET is_active = $1, updated_at = now()
      WHERE id = $2
      RETURNING id, role, name, phone, email, is_active`,
    [isActive, userId]
  );
  if (!rows[0]) throw notFound('المستخدم غير موجود', 'USER_NOT_FOUND');

  await logAdminAction(req, {
    action: isActive ? 'user.activate' : 'user.deactivate',
    entity: 'user',
    entityId: userId,
    detail: { is_active: isActive, phone: rows[0].phone, role: rows[0].role },
  });

  res.json({ data: { user: { ...serialize.user(rows[0]), is_active: rows[0].is_active } } });
}

async function deleteUser(req, res) {
  const userId = Number(req.params.id);

  if (userId === req.user.id) {
    throw new ApiError(400, 'CANNOT_DELETE_SELF', 'مش ممكن تحذف حسابك إنت');
  }

  const { rows } = await db.query('SELECT id, role FROM users WHERE id = $1', [userId]);
  if (!rows[0]) throw notFound('المستخدم غير موجود', 'USER_NOT_FOUND');

  if (rows[0].role === 'admin') {
    const admins = await db.query(
      "SELECT count(*)::int AS total FROM users WHERE role = 'admin' AND id <> $1",
      [userId]
    );
    if (admins.rows[0].total === 0) {
      throw new ApiError(400, 'LAST_ADMIN', 'مش ممكن تحذف آخر مدير في النظام');
    }
  }

  await db.query('DELETE FROM users WHERE id = $1', [userId]);

  await logAdminAction(req, {
    action: 'user.delete',
    entity: 'user',
    entityId: userId,
    detail: { role: rows[0].role },
  });

  res.json({ data: { id: userId, deleted: true } });
}

async function unlockUser(req, res) {
  const userId = Number(req.params.id);

  const { rows } = await db.query(
    `UPDATE users
        SET locked_until = NULL, failed_login_count = 0, last_failed_login_at = NULL, updated_at = now()
      WHERE id = $1
      RETURNING id, role, name, phone, email, is_active`,
    [userId]
  );
  if (!rows[0]) throw notFound('المستخدم غير موجود', 'USER_NOT_FOUND');

  await logAdminAction(req, {
    action: 'user.unlock',
    entity: 'user',
    entityId: userId,
    detail: { phone: rows[0].phone, role: rows[0].role },
  });

  res.json({ data: { user: { ...serialize.user(rows[0]), is_active: rows[0].is_active }, unlocked: true } });
}

module.exports = {
  listApplications,
  applicationDetail,
  approveProvider,
  rejectProvider,
  listBookings,
  stats,
  listUsers,
  setUserStatus,
  deleteUser,
  unlockUser,
};
