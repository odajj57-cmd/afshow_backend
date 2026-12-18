'use strict';

const db = require('../db');
const config = require('../config');
const serialize = require('../utils/serialize');
const { notFound } = require('../errors');

async function listCategories(req, res) {
  const { rows } = await db.query(
    `SELECT c.id, c.name,
            count(p.id) FILTER (WHERE p.status = 'approved') AS providers_count
       FROM categories c
       LEFT JOIN providers p ON p.category_id = c.id
      GROUP BY c.id, c.name
      ORDER BY providers_count DESC, c.name ASC`
  );
  res.json({ data: rows });
}

async function listSubcategories(req, res) {
  const categoryId = Number(req.params.id);

  const { rows } = await db.query(
    `SELECT s.id, s.name, s.is_general, s.sort_order,
            (SELECT count(DISTINCT p.id)
               FROM providers p
               LEFT JOIN services sv ON sv.provider_id = p.id AND sv.is_active
              WHERE p.status = 'approved'
                AND (
                  (s.is_general AND p.category_id = s.category_id)
                  OR (NOT s.is_general AND sv.subcategory_id = s.id)
                )
            ) AS providers_count
       FROM subcategories s
      WHERE s.category_id = $1 AND s.is_active
      ORDER BY s.is_general DESC, s.sort_order, s.name`,
    [categoryId]
  );

  res.json({ data: rows });
}

async function listProviders(req, res) {
  const { q, category, subcategory, city, sort, page, limit } = req.valid.query;

  const params = [];
  const where = [`p.status = 'approved'`];

  if (q) {
    params.push(`%${q}%`);
    where.push(
      `(p.business_name ILIKE $${params.length} OR p.description ILIKE $${params.length} OR c.name ILIKE $${params.length} OR p.city ILIKE $${params.length})`
    );
  }
  if (category) {
    if (/^\d+$/.test(String(category))) {
      params.push(Number(category));
      where.push(`p.category_id = $${params.length}`);
    } else {
      params.push(category);
      where.push(`lower(c.name) = lower($${params.length})`);
    }
  }
  if (city) {
    params.push(`%${city}%`);
    where.push(`p.city ILIKE $${params.length}`);
  }
  if (subcategory) {
    const sub = await db.query(
      'SELECT id, category_id, is_general FROM subcategories WHERE id = $1 AND is_active',
      [subcategory]
    );
    if (!sub.rowCount) throw notFound('القسم الفرعي غير موجود', 'SUBCATEGORY_NOT_FOUND');

    if (sub.rows[0].is_general) {

      params.push(sub.rows[0].category_id);
      where.push(`p.category_id = $${params.length}`);
    } else {
      params.push(subcategory);
      where.push(
        `EXISTS (SELECT 1 FROM services sv
                  WHERE sv.provider_id = p.id AND sv.is_active AND sv.subcategory_id = $${params.length})`
      );
    }
  }

  const orderBy =
    {
      rating: 'p.rating_avg DESC, p.rating_count DESC, p.id DESC',
      price_asc: 'price_from ASC, p.id DESC',
      price_desc: 'price_from DESC, p.id DESC',
      newest: 'p.created_at DESC',
    }[sort || 'rating'] || 'p.rating_avg DESC, p.id DESC';

  const whereSql = `WHERE ${where.join(' AND ')}`;

  const countResult = await db.query(
    `SELECT count(*) AS total
       FROM providers p
       LEFT JOIN categories c ON c.id = p.category_id
       ${whereSql}`,
    params
  );

  const { rows } = await db.query(
    `SELECT p.id, p.business_name, p.category_id, c.name AS category_name, p.description, p.city,
            p.service_areas, p.latitude, p.longitude, p.rating_avg, p.rating_count, p.created_at,
            u.name AS owner_name,
            ${serialize.AVATAR_SQL},
            (SELECT min(s.price) FROM services s WHERE s.provider_id = p.id AND s.is_active) AS price_from,
            (SELECT sc.name
               FROM services sv
               JOIN subcategories sc ON sc.id = sv.subcategory_id
              WHERE sv.provider_id = p.id AND sv.is_active
              ORDER BY sv.price ASC
              LIMIT 1) AS service_name
       FROM providers p
       LEFT JOIN categories c ON c.id = p.category_id
       LEFT JOIN users u ON u.id = p.user_id
       ${whereSql}
      ORDER BY ${orderBy}
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, (page - 1) * limit]
  );

  res.json({
    data: rows.map(serialize.providerPublic),
    meta: serialize.pagination({ page, limit, total: countResult.rows[0].total }),
  });
}

const SERVICE_SELECT = `s.id, s.name, s.description, s.price, s.duration_minutes, s.image_path,
            s.subcategory_id, s.created_at,
            sc.name AS subcategory_name,
            p.id AS provider_id, p.business_name, p.city, p.address,
            p.latitude, p.longitude,
            p.rating_avg, p.rating_count,
            c.name AS category_name,
            u.name AS owner_name,
            ${serialize.AVATAR_SQL}`;

const SERVICE_FROM = `FROM services s
       JOIN providers p ON p.id = s.provider_id
       JOIN users u ON u.id = p.user_id
       LEFT JOIN subcategories sc ON sc.id = s.subcategory_id
       LEFT JOIN categories c ON c.id = p.category_id`;

const DIACRITICS = '\u064B\u064C\u064D\u064E\u064F\u0650\u0651\u0652\u0640\u0670';
const LETTERS_FROM = '\u0623\u0625\u0622\u0629\u0649\u0624\u0626';
const LETTERS_TO = '\u0627\u0627\u0627\u0647\u064A\u0648\u064A';

function serviceOrderBy(sort) {
  return (
    {
      rating: 'p.rating_avg DESC, p.rating_count DESC, s.id DESC',
      price_asc: 's.price ASC, s.id DESC',
      price_desc: 's.price DESC, s.id DESC',
      newest: 's.created_at DESC, s.id DESC',
    }[sort || 'rating'] || 'p.rating_avg DESC, p.rating_count DESC, s.id DESC'
  );
}

function normalizedSql(column) {
  return `lower(translate(translate(coalesce(${column}, ''), '${DIACRITICS}', ''), '${LETTERS_FROM}', '${LETTERS_TO}'))`;
}

function normalizeArabic(value) {
  return String(value || '')
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[\u0623\u0625\u0622]/g, '\u0627')
    .replace(/\u0629/g, '\u0647')
    .replace(/\u0649/g, '\u064A')
    .replace(/\u0624/g, '\u0648')
    .replace(/\u0626/g, '\u064A')
    .trim()
    .toLowerCase();
}

async function listServices(req, res) {
  const subcategoryId = Number(req.params.id);
  const { sort, page, limit } = req.valid.query;

  const sub = await db.query(
    'SELECT id, category_id, is_general FROM subcategories WHERE id = $1 AND is_active',
    [subcategoryId]
  );
  if (!sub.rowCount) throw notFound('القسم الفرعي غير موجود', 'SUBCATEGORY_NOT_FOUND');

  const params = [];
  const where = ['s.is_active', "p.status = 'approved'"];

  if (sub.rows[0].is_general) {
    params.push(sub.rows[0].category_id);
    where.push(`p.category_id = $${params.length}`);
  } else {
    params.push(subcategoryId);
    where.push(`s.subcategory_id = $${params.length}`);
  }

  const orderBy = serviceOrderBy(sort);
  const whereSql = `WHERE ${where.join(' AND ')}`;

  const countResult = await db.query(
    `SELECT count(*) AS total ${SERVICE_FROM} ${whereSql}`,
    params
  );

  const { rows } = await db.query(
    `SELECT ${SERVICE_SELECT} ${SERVICE_FROM} ${whereSql}
      ORDER BY ${orderBy}
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, (page - 1) * limit]
  );

  res.json({
    data: rows.map(serialize.servicePublic),
    meta: serialize.pagination({ page, limit, total: countResult.rows[0].total }),
  });
}

async function searchServices(req, res) {
  const { q, sort, page, limit } = req.valid.query;
  const needle = normalizeArabic(q);

  if (!needle) {
    res.json({
      data: [],
      meta: serialize.pagination({ page, limit, total: 0 }),
    });
    return;
  }

  const pattern = `%${needle.replace(/[\\%_]/g, (match) => `\\${match}`)}%`;

  const params = [pattern];
  const where = [
    's.is_active',
    "p.status = 'approved'",
    `(${normalizedSql('s.name')} LIKE $1
      OR ${normalizedSql('s.description')} LIKE $1
      OR ${normalizedSql('sc.name')} LIKE $1
      OR ${normalizedSql('p.business_name')} LIKE $1)`,
  ];

  const whereSql = `WHERE ${where.join(' AND ')}`;
  const orderBy = serviceOrderBy(sort);

  const countResult = await db.query(
    `SELECT count(*) AS total ${SERVICE_FROM} ${whereSql}`,
    params
  );

  const { rows } = await db.query(
    `SELECT ${SERVICE_SELECT} ${SERVICE_FROM} ${whereSql}
      ORDER BY ${orderBy}
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, (page - 1) * limit]
  );

  res.json({
    data: rows.map(serialize.servicePublic),
    meta: serialize.pagination({ page, limit, total: countResult.rows[0].total }),
  });
}

async function findApprovedProvider(id) {
  const { rows } = await db.query(
    `SELECT p.id, p.business_name, p.category_id, c.name AS category_name, p.description, p.city,
            p.address, p.service_areas, p.latitude, p.longitude, p.rating_avg, p.rating_count,
            p.status, p.created_at,
            u.name AS owner_name, u.phone AS owner_phone,
            ${serialize.AVATAR_SQL},
            (SELECT sc.name
               FROM services sv
               JOIN subcategories sc ON sc.id = sv.subcategory_id
              WHERE sv.provider_id = p.id AND sv.is_active
              ORDER BY sv.price ASC
              LIMIT 1) AS service_name
       FROM providers p
       LEFT JOIN categories c ON c.id = p.category_id
       LEFT JOIN users u ON u.id = p.user_id
      WHERE p.id = $1`,
    [id]
  );
  const provider = rows[0];
  if (!provider || provider.status !== 'approved') {
    throw notFound('مقدم الخدمة غير موجود', 'PROVIDER_NOT_FOUND');
  }
  return provider;
}

async function providerDetail(req, res) {
  const providerId = Number(req.params.id);
  const provider = await findApprovedProvider(providerId);

  const [services, hours, reviews] = await Promise.all([
    db.query(
      'SELECT * FROM services WHERE provider_id = $1 AND is_active ORDER BY price ASC',
      [providerId]
    ),
    db.query('SELECT * FROM working_hours WHERE provider_id = $1 ORDER BY weekday, start_time', [
      providerId,
    ]),
    db.query(
      `SELECT r.*, u.name AS customer_name
         FROM reviews r
         JOIN users u ON u.id = r.customer_id
        WHERE r.provider_id = $1
        ORDER BY r.created_at DESC
        LIMIT 10`,
      [providerId]
    ),
  ]);

  let isFavorite = false;
  if (req.user) {
    const favorite = await db.query(
      'SELECT 1 FROM favorites WHERE customer_id = $1 AND provider_id = $2',
      [req.user.id, providerId]
    );
    isFavorite = favorite.rowCount > 0;
  }

  const prices = services.rows.map((service) => service.price);

  res.json({
    data: {
      provider: {
        ...serialize.providerPublic({
          ...provider,
          price_from: prices.length ? Math.min(...prices) : null,
        }),

        phone: provider.owner_phone || null,
        address: provider.address || null,
        is_favorite: isFavorite,
      },
      services: services.rows.map(serialize.service),
      working_hours: hours.rows.map(serialize.workingHour),
      reviews: reviews.rows.map(serialize.review),
    },
  });
}

async function providerReviews(req, res) {
  const providerId = Number(req.params.id);
  await findApprovedProvider(providerId);
  const { page, limit } = req.valid.query;

  const countResult = await db.query('SELECT count(*) AS total FROM reviews WHERE provider_id = $1', [
    providerId,
  ]);

  const { rows } = await db.query(
    `SELECT r.*, u.name AS customer_name
       FROM reviews r
       JOIN users u ON u.id = r.customer_id
      WHERE r.provider_id = $1
      ORDER BY r.created_at DESC
      LIMIT $2 OFFSET $3`,
    [providerId, limit, (page - 1) * limit]
  );

  res.json({
    data: rows.map(serialize.review),
    meta: serialize.pagination({ page, limit, total: countResult.rows[0].total }),
  });
}

async function availability(req, res) {
  const providerId = Number(req.params.id);
  await findApprovedProvider(providerId);

  const { date, service_id: serviceId } = req.valid.query;
  let duration = 30;

  if (serviceId) {
    const service = await db.query(
      'SELECT duration_minutes FROM services WHERE id = $1 AND provider_id = $2 AND is_active',
      [serviceId, providerId]
    );
    if (!service.rowCount) throw notFound('الخدمة غير موجودة', 'SERVICE_NOT_FOUND');
    duration = service.rows[0].duration_minutes;
  }

  const { rows } = await db.query(
    `WITH day_hours AS (
       SELECT start_time, end_time
         FROM working_hours
        WHERE provider_id = $1
          AND weekday = EXTRACT(DOW FROM $2::date)::int
     ),
     slots AS (
       SELECT gs AS slot_ts
         FROM day_hours,
              generate_series(
                ($2::date + day_hours.start_time) AT TIME ZONE $4,
                (($2::date + day_hours.end_time) AT TIME ZONE $4) - make_interval(mins => $3),
                interval '30 minutes'
              ) AS gs
     )
     SELECT to_char(s.slot_ts AT TIME ZONE $4, 'HH24:MI') AS time,
            s.slot_ts AS starts_at,
            EXISTS (
              SELECT 1
                FROM bookings b
               WHERE b.provider_id = $1
                 AND b.status IN ('pending', 'accepted')
                 AND b.scheduled_at < (s.slot_ts + make_interval(mins => $3))
                 AND b.scheduled_at + make_interval(mins => b.duration_minutes) > s.slot_ts
            ) AS taken
       FROM slots s
      WHERE s.slot_ts > now()
      ORDER BY s.slot_ts
      LIMIT 200`,
    [providerId, date, duration, config.timezone]
  );

  res.json({
    data: {
      date,
      timezone: config.timezone,
      duration_minutes: duration,
      slots: rows,
    },
  });
}

module.exports = {
  listCategories,
  listSubcategories,
  listServices,
  searchServices,
  listProviders,
  providerDetail,
  providerReviews,
  availability,
};
