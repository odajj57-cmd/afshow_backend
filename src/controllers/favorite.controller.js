'use strict';

const db = require('../db');
const serialize = require('../utils/serialize');
const { notFound } = require('../errors');

const SERVICE_SELECT = `s.id, s.name, s.description, s.price, s.duration_minutes, s.image_path,
            s.subcategory_id, s.created_at,
            sc.name AS subcategory_name,
            p.id AS provider_id, p.business_name, p.city, p.address,
            p.rating_avg, p.rating_count,
            c.name AS category_name,
            u.name AS owner_name,
            ${serialize.AVATAR_SQL}`;

const SERVICE_FROM = `FROM services s
       JOIN providers p ON p.id = s.provider_id
       JOIN users u ON u.id = p.user_id
       LEFT JOIN subcategories sc ON sc.id = s.subcategory_id
       LEFT JOIN categories c ON c.id = p.category_id`;

async function listFavorites(req, res) {
  const { rows } = await db.query(
    `SELECT ${SERVICE_SELECT}, sf.created_at AS favorited_at
       ${SERVICE_FROM}
       JOIN service_favorites sf ON sf.service_id = s.id
      WHERE sf.user_id = $1
        AND s.is_active
        AND p.status = 'approved'
      ORDER BY sf.created_at DESC`,
    [req.user.id]
  );

  res.json({
    data: rows.map((row) => ({ ...serialize.servicePublic(row), favorited_at: row.favorited_at })),
  });
}

async function listFavoriteIds(req, res) {
  const { rows } = await db.query(
    `SELECT sf.service_id
       FROM service_favorites sf
       JOIN services s ON s.id = sf.service_id
       JOIN providers p ON p.id = s.provider_id
      WHERE sf.user_id = $1
        AND s.is_active
        AND p.status = 'approved'
      ORDER BY sf.created_at DESC`,
    [req.user.id]
  );

  res.json({ data: rows.map((row) => row.service_id) });
}

async function checkFavorite(req, res) {
  const serviceId = Number(req.params.serviceId);

  const { rowCount } = await db.query(
    'SELECT 1 FROM service_favorites WHERE user_id = $1 AND service_id = $2',
    [req.user.id, serviceId]
  );

  res.json({ data: { service_id: serviceId, is_favorite: rowCount > 0 } });
}

async function addFavorite(req, res) {
  const serviceId = Number(req.params.serviceId);

  const service = await db.query(
    `SELECT s.id
       FROM services s
       JOIN providers p ON p.id = s.provider_id
      WHERE s.id = $1 AND s.is_active AND p.status = 'approved'`,
    [serviceId]
  );
  if (!service.rowCount) throw notFound('الخدمة غير موجودة', 'SERVICE_NOT_FOUND');

  await db.query(
    `INSERT INTO service_favorites (user_id, service_id) VALUES ($1, $2)
     ON CONFLICT (user_id, service_id) DO NOTHING`,
    [req.user.id, serviceId]
  );

  res.status(201).json({ data: { service_id: serviceId, is_favorite: true } });
}

async function removeFavorite(req, res) {
  const serviceId = Number(req.params.serviceId);

  await db.query('DELETE FROM service_favorites WHERE user_id = $1 AND service_id = $2', [
    req.user.id,
    serviceId,
  ]);

  res.json({ data: { service_id: serviceId, is_favorite: false } });
}

module.exports = { listFavorites, listFavoriteIds, checkFavorite, addFavorite, removeFavorite };
