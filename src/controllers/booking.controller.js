'use strict';

const db = require('../db');
const config = require('../config');
const serialize = require('../utils/serialize');
const { notifyUser } = require('../utils/notify');
const { badRequest, conflict, forbidden, notFound } = require('../errors');

const BOOKING_SELECT = `
  SELECT b.*, p.business_name,
         rv.rating AS review_rating,
         rv.comment AS review_comment,
         rv.created_at AS review_created_at,
         EXISTS (SELECT 1 FROM reviews r WHERE r.booking_id = b.id) AS has_review
    FROM bookings b
    JOIN providers p ON p.id = b.provider_id
    LEFT JOIN reviews rv ON rv.booking_id = b.id`;

async function findBooking(bookingId) {
  const { rows } = await db.query(`${BOOKING_SELECT} WHERE b.id = $1`, [bookingId]);
  return rows[0];
}

async function requireBookingAccess(bookingId, user) {
  const booking = await findBooking(bookingId);
  if (!booking) throw notFound('الحجز غير موجود', 'BOOKING_NOT_FOUND');

  if (user.role === 'admin') return booking;
  if (user.role === 'customer' && booking.customer_id === user.id) return booking;

  if (user.role === 'provider') {
    const provider = await db.query('SELECT id FROM providers WHERE user_id = $1', [user.id]);
    if (provider.rowCount && provider.rows[0].id === booking.provider_id) return booking;
  }

  throw forbidden('مش مسموح لك تشوف الحجز ده', 'BOOKING_FORBIDDEN');
}

async function createBooking(req, res) {
  const {
    provider_id: providerId,
    service_id: serviceId,
    scheduled_at: scheduledAt,
    customer_name: customerName,
    customer_phone: customerPhone,
    notes,
  } = req.body;

  const provider = await db.query(
    'SELECT id, user_id, status, business_name FROM providers WHERE id = $1',
    [providerId]
  );
  if (!provider.rowCount) throw notFound('مقدم الخدمة غير موجود', 'PROVIDER_NOT_FOUND');
  if (provider.rows[0].status !== 'approved') {
    throw badRequest('PROVIDER_NOT_APPROVED', 'مقدم الخدمة لسه مش متفعّل');
  }

  const service = await db.query(
    'SELECT id, name, price, duration_minutes, is_active FROM services WHERE id = $1 AND provider_id = $2',
    [serviceId, providerId]
  );
  if (!service.rowCount || !service.rows[0].is_active) {
    throw notFound('الخدمة غير موجودة أو غير متاحة', 'SERVICE_NOT_FOUND');
  }
  const chosenService = service.rows[0];

  const when = new Date(scheduledAt);
  if (Number.isNaN(when.getTime())) throw badRequest('INVALID_DATE', 'صيغة التاريخ غير صحيحة');
  if (when.getTime() < Date.now()) throw badRequest('DATE_IN_PAST', 'اختار ميعاد في المستقبل');

  const hoursCount = await db.query('SELECT count(*) AS count FROM working_hours WHERE provider_id = $1', [
    providerId,
  ]);
  if (hoursCount.rows[0].count > 0) {
    const inside = await db.query(
      `SELECT 1
         FROM working_hours w
        WHERE w.provider_id = $1
          AND w.weekday = EXTRACT(DOW FROM ($2::timestamptz AT TIME ZONE $3))::int
          AND w.start_time <= ($2::timestamptz AT TIME ZONE $3)::time
          AND w.end_time >= (($2::timestamptz AT TIME ZONE $3)::time + make_interval(mins => $4))
        LIMIT 1`,
      [providerId, when.toISOString(), config.timezone, chosenService.duration_minutes]
    );
    if (!inside.rowCount) {
      throw badRequest('OUTSIDE_WORKING_HOURS', 'الميعاد ده خارج مواعيد عمل مقدم الخدمة');
    }
  }

  const clash = await db.query(
    `SELECT 1
       FROM bookings
      WHERE provider_id = $1
        AND status IN ('pending', 'accepted')
        AND scheduled_at < ($2::timestamptz + make_interval(mins => $3))
        AND scheduled_at + make_interval(mins => duration_minutes) > $2::timestamptz
      LIMIT 1`,
    [providerId, when.toISOString(), chosenService.duration_minutes]
  );
  if (clash.rowCount) {
    throw conflict('SLOT_TAKEN', 'الميعاد ده محجوز بالفعل، اختار ميعاد تاني');
  }

  const bookingId = await db.withTransaction(async (client) => {
    const { rows } = await client.query(
      `INSERT INTO bookings
         (customer_id, provider_id, service_id, service_name, price, duration_minutes,
          scheduled_at, customer_name, customer_phone, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING id`,
      [
        req.user.id,
        providerId,
        chosenService.id,
        chosenService.name,
        chosenService.price,
        chosenService.duration_minutes,
        when.toISOString(),
        customerName || req.user.name,
        customerPhone || req.user.phone,
        notes || null,
      ]
    );

    const created = rows[0];

    await notifyUser(client, {
      userId: provider.rows[0].user_id,
      type: 'booking_created',
      title: 'طلب حجز جديد',
      body: `${customerName || req.user.name} طلب "${chosenService.name}"`,
      data: {
        booking_id: created.id,
        provider_id: providerId,
        service_id: chosenService.id,
      },
    });

    return created.id;
  });

  const booking = await findBooking(bookingId);
  res.status(201).json({ data: { booking: serialize.booking(booking) } });
}

async function listMyBookings(req, res) {
  const { status, page, limit } = req.valid.query;
  const params = [req.user.id];
  let where = 'WHERE b.customer_id = $1';

  if (status) {
    params.push(status);
    where += ` AND b.status = $${params.length}`;
  }

  const countResult = await db.query(`SELECT count(*) AS total FROM bookings b ${where}`, params);

  const { rows } = await db.query(
    `${BOOKING_SELECT} ${where}
      ORDER BY b.scheduled_at DESC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, (page - 1) * limit]
  );

  res.json({
    data: rows.map(serialize.booking),
    meta: serialize.pagination({ page, limit, total: countResult.rows[0].total }),
  });
}

async function getBooking(req, res) {
  const booking = await requireBookingAccess(Number(req.params.id), req.user);
  res.json({ data: { booking: serialize.booking(booking) } });
}

async function cancelBooking(req, res) {
  const bookingId = Number(req.params.id);
  const booking = await requireBookingAccess(bookingId, req.user);

  if (booking.customer_id !== req.user.id) {
    throw forbidden('إلغاء الحجز متاح للعميل صاحب الحجز فقط', 'CANCEL_NOT_ALLOWED');
  }
  if (!['pending', 'accepted'].includes(booking.status)) {
    throw conflict('INVALID_STATUS', 'الحجز مش قابل للإلغاء في حالته الحالية');
  }
  if (new Date(booking.scheduled_at).getTime() < Date.now()) {
    throw badRequest('DATE_IN_PAST', 'مينفعش تلغي حجز وقته عدّى');
  }

  await db.withTransaction(async (client) => {
    await client.query(
      `UPDATE bookings SET status = 'cancelled', updated_at = now() WHERE id = $1`,
      [bookingId]
    );

    const owner = await client.query('SELECT user_id FROM providers WHERE id = $1', [
      booking.provider_id,
    ]);

    if (owner.rowCount) {
      await notifyUser(client, {
        userId: owner.rows[0].user_id,
        type: 'booking_cancelled',
        title: 'العميل لغى الحجز',
        body: `الحجز على "${booking.service_name}" اتلغى من ${booking.customer_name}`,
        data: { booking_id: bookingId, provider_id: booking.provider_id },
      });
    }
  });

  const updated = await findBooking(bookingId);
  res.json({ data: { booking: serialize.booking(updated) } });
}

async function reviewBooking(req, res) {
  const bookingId = Number(req.params.id);
  const { rating, comment } = req.body;

  const { rows } = await db.query('SELECT * FROM bookings WHERE id = $1', [bookingId]);
  const booking = rows[0];
  if (!booking) throw notFound('الحجز غير موجود', 'BOOKING_NOT_FOUND');
  if (booking.customer_id !== req.user.id) {
    throw forbidden('تقدر تقيّم حجوزاتك بس', 'REVIEW_FORBIDDEN');
  }
  if (booking.status !== 'completed') {
    throw badRequest('BOOKING_NOT_COMPLETED', 'التقييم متاح بعد إتمام الحجز');
  }

  const already = await db.query('SELECT 1 FROM reviews WHERE booking_id = $1', [bookingId]);
  if (already.rowCount) throw conflict('ALREADY_REVIEWED', 'تم تقييم هذا الحجز بالفعل');

  const review = await db.withTransaction(async (client) => {
    const inserted = await client.query(
      `INSERT INTO reviews (booking_id, provider_id, customer_id, rating, comment)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [bookingId, booking.provider_id, req.user.id, rating, comment || null]
    );

    await client.query(
      `UPDATE providers p
          SET rating_avg = COALESCE(stats.avg_rating, 0),
              rating_count = COALESCE(stats.total, 0),
              updated_at = now()
         FROM (
           SELECT round(avg(rating)::numeric, 2) AS avg_rating, count(*) AS total
             FROM reviews WHERE provider_id = $1
         ) AS stats
        WHERE p.id = $1`,
      [booking.provider_id]
    );

    return inserted.rows[0];
  });

  res.status(201).json({
    data: { review: serialize.review({ ...review, customer_name: req.user.name }) },
  });
}

module.exports = { createBooking, listMyBookings, getBooking, cancelBooking, reviewBooking };
