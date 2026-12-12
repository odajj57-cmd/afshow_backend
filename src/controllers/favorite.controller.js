'use strict';

const db = require('../db');
const serialize = require('../utils/serialize');
const { notFound } = require('../errors');

// GET /api/favorites
async function listFavorites(req, res) {
  const { rows } = await db.query(
    `SELECT p.id, p.business_name, p.category_id, c.name AS category_name, p.description, p.city,
            p.service_areas, p.rating_avg, p.rating_count, p.created_at, f.created_at AS favorited_at,
            (SELECT min(s.price) FROM services s WHERE s.provider_id = p.id AND s.is_active) AS price_from
       FROM favorites f
       JOIN providers p ON p.id = f.provider_id
       LEFT JOIN categories c ON c.id = p.category_id
      WHERE f.customer_id = $1 AND p.status = 'approved'
      ORDER BY f.created_at DESC`,
    [req.user.id]
  );

  res.json({
    data: rows.map((row) => ({ ...serialize.providerPublic(row), favorited_at: row.favorited_at })),
  });
}

// POST /api/favorites/:providerId
async function addFavorite(req, res) {
  const providerId = Number(req.params.providerId);

  const provider = await db.query('SELECT id, status FROM providers WHERE id = $1', [providerId]);
  if (!provider.rowCount || provider.rows[0].status !== 'approved') {
    throw notFound('مقدم الخدمة غير موجود', 'PROVIDER_NOT_FOUND');
  }

  await db.query(
    `INSERT INTO favorites (customer_id, provider_id) VALUES ($1, $2)
     ON CONFLICT (customer_id, provider_id) DO NOTHING`,
    [req.user.id, providerId]
  );

  res.status(201).json({ data: { provider_id: providerId, is_favorite: true } });
}

// DELETE /api/favorites/:providerId
async function removeFavorite(req, res) {
  const providerId = Number(req.params.providerId);
  await db.query('DELETE FROM favorites WHERE customer_id = $1 AND provider_id = $2', [
    req.user.id,
    providerId,
  ]);
  res.json({ data: { provider_id: providerId, is_favorite: false } });
}

module.exports = { listFavorites, addFavorite, removeFavorite };
