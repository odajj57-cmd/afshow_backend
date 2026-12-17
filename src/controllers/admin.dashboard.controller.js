'use strict';

const db = require('../db');
const serialize = require('../utils/serialize');
const { notFound, badRequest } = require('../errors');
const { logAdminAction } = require('../utils/adminLog');

async function settingsRow() {
  const { rows } = await db.query('SELECT * FROM platform_settings WHERE id = 1');
  return rows[0] || {};
}

async function overview(req, res) {
  const [bookings, providers, users, revenue, support, pendingTransfers] = await Promise.all([
    db.query(`SELECT
                count(*) FILTER (WHERE scheduled_at::date = current_date) AS today,
                count(*) FILTER (WHERE status = 'pending') AS pending,
                count(*) FILTER (WHERE status = 'completed') AS completed,
                count(*) AS total
                FROM bookings`),
    db.query(`SELECT
                count(*) FILTER (WHERE status = 'pending') AS pending,
                count(*) FILTER (WHERE status = 'approved') AS approved,
                count(*) AS total
                FROM providers`),
    db.query(`SELECT
                count(*) FILTER (WHERE role = 'customer') AS customers,
                count(*) FILTER (WHERE role = 'customer' AND created_at >= date_trunc('month', current_date)) AS new_customers,
                count(*) FILTER (WHERE role = 'provider') AS providers,
                count(*) AS users
                FROM users`),
    db.query(`SELECT
                COALESCE(sum(price) FILTER (WHERE scheduled_at::date = current_date), 0) AS today,
                COALESCE(sum(price) FILTER (WHERE scheduled_at >= date_trunc('week', current_date)), 0) AS week,
                COALESCE(sum(price) FILTER (WHERE scheduled_at >= date_trunc('month', current_date)), 0) AS month,
                COALESCE(sum(price), 0) AS all_time
                FROM bookings
               WHERE status IN ('accepted', 'completed')`),
    db.query(`SELECT count(*) AS unread FROM support_messages WHERE sender_role = 'user' AND read_at IS NULL`),
    db.query(`SELECT count(*) AS pending FROM payout_transfers WHERE status = 'pending'`),
  ]);

  const b = bookings.rows[0];
  const p = providers.rows[0];
  const u = users.rows[0];
  const r = revenue.rows[0];

  res.json({
    data: {
      bookings_today: Number(b.today),
      bookings_pending: Number(b.pending),
      bookings_completed: Number(b.completed),
      bookings_total: Number(b.total),
      providers_pending: Number(p.pending),
      providers_approved: Number(p.approved),
      providers_total: Number(p.total),
      customers: Number(u.customers),
      new_customers_month: Number(u.new_customers),
      provider_users: Number(u.providers),
      users_total: Number(u.users),
      revenue_today: Number(r.today),
      revenue_week: Number(r.week),
      revenue_month: Number(r.month),
      revenue_all_time: Number(r.all_time),
      support_unread: Number(support.rows[0].unread),
      transfers_pending: Number(pendingTransfers.rows[0].pending),
    },
  });
}

async function customers(req, res) {
  const { page, limit, q } = req.valid.query;
  const params = [];
  let where = "WHERE u.role = 'customer'";

  if (q) {
    params.push(`%${q}%`);
    where += ` AND (u.name ILIKE $${params.length} OR u.phone ILIKE $${params.length})`;
  }

  const countResult = await db.query(`SELECT count(*) AS total FROM users u ${where}`, params);

  const { rows } = await db.query(
    `SELECT u.id, u.name, u.phone, u.email, u.is_active, u.created_at,
            COALESCE(b.total, 0) AS bookings_count,
            COALESCE(b.completed, 0) AS completed_count,
            COALESCE(b.spend, 0) AS spend,
            b.last_booking_at
       FROM users u
       LEFT JOIN (
         SELECT customer_id,
                count(*) AS total,
                count(*) FILTER (WHERE status = 'completed') AS completed,
                COALESCE(sum(price) FILTER (WHERE status IN ('accepted', 'completed')), 0) AS spend,
                max(created_at) AS last_booking_at
           FROM bookings
          GROUP BY customer_id
       ) b ON b.customer_id = u.id
       ${where}
      ORDER BY COALESCE(b.spend, 0) DESC, u.created_at DESC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, (page - 1) * limit]
  );

  res.json({
    data: rows.map((row) => ({
      id: row.id,
      name: row.name,
      phone: row.phone,
      email: row.email,
      is_active: row.is_active,
      created_at: row.created_at,
      bookings_count: Number(row.bookings_count),
      completed_count: Number(row.completed_count),
      spend: Number(row.spend),
      last_visit_at: row.last_booking_at,
    })),
    meta: serialize.pagination({ page, limit, total: countResult.rows[0].total }),
  });
}

async function services(req, res) {
  const { page, limit, q, active } = req.valid.query;
  const params = [];
  const where = [];

  if (q) {
    params.push(`%${q}%`);
    where.push(`(s.name ILIKE $${params.length} OR p.business_name ILIKE $${params.length})`);
  }
  if (active !== undefined) {
    params.push(active);
    where.push(`s.is_active = $${params.length}`);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const countResult = await db.query(
    `SELECT count(*) AS total FROM services s JOIN providers p ON p.id = s.provider_id ${whereSql}`,
    params
  );

  const { rows } = await db.query(
    `SELECT s.id, s.name, s.price, s.duration_minutes, s.is_active, s.created_at,
            p.id AS provider_id, p.business_name, p.status AS provider_status,
            c.name AS category_name
       FROM services s
       JOIN providers p ON p.id = s.provider_id
       LEFT JOIN categories c ON c.id = p.category_id
       ${whereSql}
      ORDER BY s.created_at DESC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, (page - 1) * limit]
  );

  res.json({
    data: rows.map((row) => ({
      id: row.id,
      name: row.name,
      price: Number(row.price),
      duration_minutes: row.duration_minutes,
      is_active: row.is_active,
      category: row.category_name || null,
      provider: { id: row.provider_id, business_name: row.business_name, status: row.provider_status },
      created_at: row.created_at,
    })),
    meta: serialize.pagination({ page, limit, total: countResult.rows[0].total }),
  });
}

async function toggleService(req, res) {
  const id = Number(req.params.id);
  const { rows } = await db.query(
    `UPDATE services SET is_active = NOT is_active, updated_at = now()
      WHERE id = $1 RETURNING id, is_active`,
    [id]
  );
  if (!rows[0]) throw notFound('الخدمة غير موجودة', 'SERVICE_NOT_FOUND');

  await logAdminAction(req, {
    action: 'service.toggle',
    entity: 'service',
    entityId: rows[0].id,
    detail: { is_active: rows[0].is_active },
  });

  res.json({ data: { id: rows[0].id, is_active: rows[0].is_active } });
}

async function categories(req, res) {
  const { rows } = await db.query(
    `SELECT c.id, c.name, COALESCE(c.is_active, true) AS is_active,
            count(s.id) AS services_count,
            COALESCE(round(avg(s.price)::numeric, 2), 0) AS avg_price
       FROM categories c
       LEFT JOIN providers p ON p.category_id = c.id
       LEFT JOIN services s ON s.provider_id = p.id
      GROUP BY c.id, c.name, c.is_active
      ORDER BY c.name ASC`
  );

  res.json({
    data: rows.map((row) => ({
      id: row.id,
      name: row.name,
      is_active: row.is_active,
      services_count: Number(row.services_count),
      avg_price: Number(row.avg_price),
    })),
  });
}

async function createCategory(req, res) {
  const { rows } = await db.query(
    `INSERT INTO categories (name) VALUES ($1) RETURNING id, name`,
    [req.body.name]
  );

  await logAdminAction(req, {
    action: 'category.create',
    entity: 'category',
    entityId: rows[0].id,
    detail: { name: rows[0].name },
  });

  res.status(201).json({ data: { id: rows[0].id, name: rows[0].name, is_active: true, services_count: 0, avg_price: 0 } });
}

async function toggleCategory(req, res) {
  const id = Number(req.params.id);
  const { rows } = await db.query(
    `UPDATE categories SET is_active = NOT COALESCE(is_active, true) WHERE id = $1 RETURNING id, is_active`,
    [id]
  );
  if (!rows[0]) throw notFound('القسم غير موجود', 'CATEGORY_NOT_FOUND');

  await logAdminAction(req, {
    action: 'category.toggle',
    entity: 'category',
    entityId: rows[0].id,
    detail: { is_active: rows[0].is_active },
  });

  res.json({ data: { id: rows[0].id, is_active: rows[0].is_active } });
}

async function revenue(req, res) {
  const { months } = req.valid.query;
  const settings = await settingsRow();
  const commissionPercent = Number(settings.commission_percent || 0);

  const monthly = await db.query(
    `SELECT to_char(date_trunc('month', scheduled_at), 'YYYY-MM') AS month,
            COALESCE(sum(price), 0) AS total,
            count(*) AS bookings
       FROM bookings
      WHERE status IN ('accepted', 'completed')
        AND scheduled_at >= date_trunc('month', current_date) - ($1::int - 1) * interval '1 month'
      GROUP BY 1
      ORDER BY 1`,
    [months]
  );

  const topProviders = await db.query(
    `SELECT p.id, p.business_name, COALESCE(sum(b.price), 0) AS total, count(b.id) AS bookings
       FROM bookings b
       JOIN providers p ON p.id = b.provider_id
      WHERE b.status IN ('accepted', 'completed')
      GROUP BY p.id, p.business_name
      ORDER BY total DESC
      LIMIT 8`
  );

  const totals = await db.query(
    `SELECT
        COALESCE(sum(price) FILTER (WHERE scheduled_at::date = current_date), 0) AS today,
        COALESCE(sum(price) FILTER (WHERE scheduled_at >= date_trunc('week', current_date)), 0) AS week,
        COALESCE(sum(price) FILTER (WHERE scheduled_at >= date_trunc('month', current_date)), 0) AS month,
        COALESCE(sum(price), 0) AS all_time
       FROM bookings
      WHERE status IN ('accepted', 'completed')`
  );

  const users = await db.query('SELECT count(*) AS total FROM users');

  const t = totals.rows[0];
  const allTime = Number(t.all_time);

  res.json({
    data: {
      totals: {
        today: Number(t.today),
        week: Number(t.week),
        month: Number(t.month),
        all_time: allTime,
        commission: Number(((allTime * commissionPercent) / 100).toFixed(2)),
        commission_percent: commissionPercent,
        users: Number(users.rows[0].total),
      },
      monthly: monthly.rows.map((row) => ({
        month: row.month,
        total: Number(row.total),
        bookings: Number(row.bookings),
      })),
      top_providers: topProviders.rows.map((row) => ({
        id: row.id,
        name: row.business_name,
        total: Number(row.total),
        bookings: Number(row.bookings),
      })),
    },
  });
}

async function payments(req, res) {
  const [account, summary, transfers] = await Promise.all([
    db.query('SELECT * FROM platform_payout_account WHERE id = 1'),
    db.query(`SELECT
                count(*) FILTER (WHERE status = 'pending') AS pending_count,
                COALESCE(sum(amount) FILTER (WHERE status = 'pending'), 0) AS pending_total,
                COALESCE(sum(amount) FILTER (WHERE status <> 'pending' AND created_at >= date_trunc('month', current_date)), 0) AS month_paid
                FROM payout_transfers`),
    db.query(
      `SELECT t.*, p.business_name
         FROM payout_transfers t
         LEFT JOIN providers p ON p.id = t.provider_id
        ORDER BY t.created_at DESC
        LIMIT 50`
    ),
  ]);

  const row = account.rows[0] || {};
  const s = summary.rows[0];

  res.json({
    data: {
      account: {
        account_holder: row.account_holder || '',
        bank_name: row.bank_name || '',
        iban: row.iban || '',
        balance: Number(row.balance || 0),
        updated_at: row.updated_at || null,
      },
      summary: {
        pending_count: Number(s.pending_count),
        pending_total: Number(s.pending_total),
        month_paid: Number(s.month_paid),
      },
      transfers: transfers.rows.map((item) => ({
        id: item.id,
        provider_name: item.business_name || 'المنصة',
        amount: Number(item.amount),
        iban: item.iban,
        status: item.status,
        note: item.note,
        created_at: item.created_at,
      })),
    },
  });
}

async function approveTransfer(req, res) {
  const id = Number(req.params.id);
  const { rows } = await db.query(
    `UPDATE payout_transfers SET status = 'completed' WHERE id = $1 AND status = 'pending' RETURNING id`,
    [id]
  );
  if (!rows[0]) throw notFound('طلب التحويل غير موجود أو تم اعتماده بالفعل', 'TRANSFER_NOT_PENDING');

  await logAdminAction(req, {
    action: 'transfer.approve',
    entity: 'payout_transfer',
    entityId: rows[0].id,
    detail: { status: 'completed' },
  });

  res.json({ data: { id: rows[0].id, status: 'completed' } });
}

async function getSettings(req, res) {
  const row = await settingsRow();
  res.json({
    data: {
      platform_name: row.platform_name || 'AFshow',
      support_phone: row.support_phone || '',
      support_email: row.support_email || '',
      commission_percent: Number(row.commission_percent || 0),
      weekly_transfer_day: row.weekly_transfer_day === undefined ? 1 : Number(row.weekly_transfer_day),
      maintenance_mode: Boolean(row.maintenance_mode),
      payments_mada: row.payments_mada !== false,
      payments_cards: row.payments_cards !== false,
      payments_apple_pay: row.payments_apple_pay !== false,
      payments_cash: row.payments_cash !== false,
      notify_bookings: row.notify_bookings !== false,
      notify_payments: row.notify_payments !== false,
      notify_messages: row.notify_messages !== false,
      updated_at: row.updated_at || null,
    },
  });
}

async function updateSettings(req, res) {
  const b = req.body;
  const { rows } = await db.query(
    `INSERT INTO platform_settings (
        id, platform_name, support_phone, support_email, commission_percent, weekly_transfer_day,
        maintenance_mode, payments_mada, payments_cards, payments_apple_pay, payments_cash,
        notify_bookings, notify_payments, notify_messages, updated_at)
     VALUES (1, $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, now())
     ON CONFLICT (id) DO UPDATE
        SET platform_name = EXCLUDED.platform_name,
            support_phone = EXCLUDED.support_phone,
            support_email = EXCLUDED.support_email,
            commission_percent = EXCLUDED.commission_percent,
            weekly_transfer_day = EXCLUDED.weekly_transfer_day,
            maintenance_mode = EXCLUDED.maintenance_mode,
            payments_mada = EXCLUDED.payments_mada,
            payments_cards = EXCLUDED.payments_cards,
            payments_apple_pay = EXCLUDED.payments_apple_pay,
            payments_cash = EXCLUDED.payments_cash,
            notify_bookings = EXCLUDED.notify_bookings,
            notify_payments = EXCLUDED.notify_payments,
            notify_messages = EXCLUDED.notify_messages,
            updated_at = now()
     RETURNING *`,
    [
      b.platform_name,
      b.support_phone || '',
      b.support_email || '',
      b.commission_percent,
      b.weekly_transfer_day,
      b.maintenance_mode,
      b.payments_mada,
      b.payments_cards,
      b.payments_apple_pay,
      b.payments_cash,
      b.notify_bookings,
      b.notify_payments,
      b.notify_messages,
    ]
  );
  await logAdminAction(req, {
    action: 'settings.update',
    entity: 'platform_settings',
    entityId: 1,
    detail: {
      commission_percent: b.commission_percent,
      maintenance_mode: b.maintenance_mode,
      payments_cards: b.payments_cards,
      payments_mada: b.payments_mada,
      payments_apple_pay: b.payments_apple_pay,
      payments_cash: b.payments_cash,
    },
  });

  res.json({ data: { updated_at: rows[0].updated_at } });
}

async function getPayout(req, res) {
  const [account, transfers] = await Promise.all([
    db.query('SELECT * FROM platform_payout_account WHERE id = 1'),
    db.query(
      `SELECT t.*, p.business_name
         FROM payout_transfers t
         LEFT JOIN providers p ON p.id = t.provider_id
        ORDER BY t.created_at DESC
        LIMIT 20`
    ),
  ]);

  const row = account.rows[0] || {};
  res.json({
    data: {
      account: {
        account_holder: row.account_holder || '',
        bank_name: row.bank_name || '',
        iban: row.iban || '',
        balance: Number(row.balance || 0),
        updated_at: row.updated_at || null,
      },
      transfers: transfers.rows.map((item) => ({
        id: item.id,
        amount: Number(item.amount),
        iban: item.iban,
        status: item.status,
        note: item.note,
        provider_name: item.business_name || null,
        created_at: item.created_at,
      })),
    },
  });
}

async function updatePayout(req, res) {
  const body = req.body;
  const { rows } = await db.query(
    `INSERT INTO platform_payout_account (id, account_holder, bank_name, iban, updated_at)
     VALUES (1, $1, $2, $3, now())
     ON CONFLICT (id) DO UPDATE
        SET account_holder = EXCLUDED.account_holder,
            bank_name = EXCLUDED.bank_name,
            iban = EXCLUDED.iban,
            updated_at = now()
     RETURNING *`,
    [body.account_holder || '', body.bank_name || '', body.iban || '']
  );
  const row = rows[0];

  await logAdminAction(req, {
    action: 'payout.update',
    entity: 'payout_account',
    entityId: 1,
    detail: { account_holder: row.account_holder, bank_name: row.bank_name, iban_tail: String(row.iban || '').slice(-4) },
  });

  res.json({
    data: {
      account_holder: row.account_holder,
      bank_name: row.bank_name,
      iban: row.iban,
      balance: Number(row.balance || 0),
      updated_at: row.updated_at,
    },
  });
}

async function requestTransfer(req, res) {
  const { amount, note } = req.body;

  const account = await db.query('SELECT iban, balance FROM platform_payout_account WHERE id = 1');
  const row = account.rows[0];
  if (!row) throw notFound('الحساب البنكي غير مسجل', 'PAYOUT_NOT_FOUND');
  if (Number(row.balance) < amount) {
    throw badRequest('PAYOUT_INSUFFICIENT', 'الرصيد المتاح أقل من المبلغ المطلوب');
  }

  const created = await db.query(
    `INSERT INTO payout_transfers (amount, iban, status, note, created_by)
     VALUES ($1, $2, 'pending', $3, $4)
     RETURNING *`,
    [amount, row.iban, note || '', req.user.id]
  );

  await db.query(
    'UPDATE platform_payout_account SET balance = balance - $1, updated_at = now() WHERE id = 1',
    [amount]
  );

  await logAdminAction(req, {
    action: 'transfer.request',
    entity: 'payout_transfer',
    entityId: created.rows[0].id,
    detail: { amount: Number(created.rows[0].amount), note: note || null },
  });

  res.status(201).json({
    data: {
      transfer: {
        id: created.rows[0].id,
        amount: Number(created.rows[0].amount),
        status: created.rows[0].status,
        created_at: created.rows[0].created_at,
      },
    },
  });
}

module.exports = {
  overview,
  customers,
  services,
  toggleService,
  categories,
  createCategory,
  toggleCategory,
  revenue,
  payments,
  approveTransfer,
  getSettings,
  updateSettings,
  getPayout,
  updatePayout,
  requestTransfer,
};
