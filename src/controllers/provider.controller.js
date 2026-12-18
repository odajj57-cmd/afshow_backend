'use strict';

const bcrypt = require('bcryptjs');

const db = require('../db');
const { signToken } = require('../utils/jwt');
const serialize = require('../utils/serialize');
const { notifyUser } = require('../utils/notify');
const { conflict, notFound, badRequest } = require('../errors');
const { fileRecord, fileUrl, removeUpload } = require('../middleware/upload');
const { normalizeTime } = require('../utils/time');

const BCRYPT_ROUNDS = 10;

const CATEGORY_ALIASES = {
  'حلاقة رجالي': 'حلاقة رجال',
  'حلاقة رجال': 'حلاقة رجال',
  'صالون نسائي': 'صالونات نسائية',
  'صالونات نسائية': 'صالونات نسائية',
  'خياطة وتعديلات': 'خياطين نساء',
  'خياطين نساء': 'خياطين نساء',
  'خياطين رجال': 'خياطين رجال',
};

async function resolveCategoryId(client, { categoryId, categoryName }) {
  if (categoryId !== undefined && categoryId !== null && categoryId !== '') {
    const found = await client.query('SELECT id FROM categories WHERE id = $1', [Number(categoryId)]);
    if (!found.rowCount) throw badRequest('CATEGORY_NOT_FOUND', 'القسم المختار مش موجود');
    return found.rows[0].id;
  }

  const clean = String(categoryName || '').trim().replace(/\s+/g, ' ');
  if (!clean) throw badRequest('CATEGORY_REQUIRED', 'اختار القسم الرئيسي');

  const name = CATEGORY_ALIASES[clean] || clean;

  const exact = await client.query(
    'SELECT id FROM categories WHERE lower(btrim(name)) = lower($1) ORDER BY id LIMIT 1',
    [name]
  );
  if (exact.rowCount) return exact.rows[0].id;

  const keyword = /صالون/.test(name)
    ? 'صالون'
    : /حلاق/.test(name)
      ? 'حلاق'
      : /خياط/.test(name)
        ? 'خياط'
        : null;
  if (keyword) {
    const fuzzy = await client.query(
      'SELECT id FROM categories WHERE name ILIKE $1 ORDER BY id LIMIT 1',
      [`%${keyword}%`]
    );
    if (fuzzy.rowCount) return fuzzy.rows[0].id;
  }

  throw badRequest('CATEGORY_NOT_FOUND', 'القسم مش موجود. اختار قسم من القائمة');
}

function assertNoOverlap(hours) {
  const byWeekday = new Map();
  for (const hour of hours) {
    const list = byWeekday.get(hour.weekday) || [];
    list.push(hour);
    byWeekday.set(hour.weekday, list);
  }
  const names = ['الأحد', 'الاتنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  for (const [weekday, list] of byWeekday) {
    list.sort((a, b) => a.start_time.localeCompare(b.start_time));
    for (let i = 1; i < list.length; i += 1) {
      if (list[i].start_time < list[i - 1].end_time) {
        throw badRequest('HOURS_OVERLAP', `مواعيد العمل متداخلة يوم ${names[weekday]}`);
      }
    }
  }
}

async function requireProvider(userId) {
  const { rows } = await db.query(
    `SELECT p.*, c.name AS category_name, u.name AS owner_name, u.phone, u.email,
            ${serialize.AVATAR_SQL}
       FROM providers p
       LEFT JOIN categories c ON c.id = p.category_id
       JOIN users u ON u.id = p.user_id
      WHERE p.user_id = $1`,
    [userId]
  );
  if (!rows[0]) throw notFound('ملف مقدم الخدمة غير موجود', 'PROVIDER_NOT_FOUND');
  return rows[0];
}

async function loadOwnBooking(providerId, bookingId) {
  const { rows } = await db.query(
    `SELECT b.*, p.business_name,
            EXISTS (SELECT 1 FROM reviews r WHERE r.booking_id = b.id) AS has_review
       FROM bookings b
       JOIN providers p ON p.id = b.provider_id
      WHERE b.id = $1 AND b.provider_id = $2`,
    [bookingId, providerId]
  );
  return rows[0];
}

async function apply(req, res) {
  const body = req.body;

  const uploaded = req.files && !Array.isArray(req.files) ? req.files : {};
  const files = uploaded.documents || (Array.isArray(req.files) ? req.files : []);
  const avatarFile = (uploaded.avatar || [])[0] || null;
  const allFiles = avatarFile ? [...files, avatarFile] : [...files];

  const docTypes = body.document_types || [];
  const hours = body.working_hours || [];

  assertNoOverlap(hours);

  let created;
  try {
    created = await db.withTransaction(async (client) => {
      const phoneTaken = await client.query('SELECT 1 FROM users WHERE phone = $1', [body.phone]);
      if (phoneTaken.rowCount) {
        throw conflict('PHONE_TAKEN', 'رقم الهاتف مسجل بالفعل، جرّب تسجيل الدخول');
      }
      if (body.email) {
        const emailTaken = await client.query('SELECT 1 FROM users WHERE lower(email) = lower($1)', [
          body.email,
        ]);
        if (emailTaken.rowCount) throw conflict('EMAIL_TAKEN', 'البريد الإلكتروني مسجل بالفعل');
      }

      const passwordHash = await bcrypt.hash(body.password, BCRYPT_ROUNDS);
      const userInsert = await client.query(
        `INSERT INTO users (role, name, phone, email, password_hash)
         VALUES ('provider', $1, $2, $3, $4)
         RETURNING id, role, name, phone, email, created_at`,
        [body.name, body.phone, body.email, passwordHash]
      );
      const user = userInsert.rows[0];

      const categoryId = await resolveCategoryId(client, {
        categoryId: body.category_id,
        categoryName: body.category,
      });

      const providerInsert = await client.query(
        `INSERT INTO providers
           (user_id, business_name, category_id, description, city, address, service_areas,
            latitude, longitude, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'pending')
         RETURNING *`,
        [
          user.id,
          body.business_name,
          categoryId,
          body.description || null,
          body.city || null,
          body.address || null,
          body.service_areas,
          body.latitude === undefined ? null : body.latitude,
          body.longitude === undefined ? null : body.longitude,
        ]
      );
      const provider = providerInsert.rows[0];

      for (let i = 0; i < files.length; i += 1) {
        const record = fileRecord(files[i], docTypes[i] || 'other');
        await client.query(
          `INSERT INTO provider_documents
             (provider_id, doc_type, file_path, original_name, mime_type, size_bytes)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            provider.id,
            record.doc_type,
            record.file_path,
            record.original_name,
            record.mime_type,
            record.size_bytes,
          ]
        );
      }

      if (avatarFile) {
        const avatarRecord = fileRecord(avatarFile, 'profile_photo');
        await client.query(
          `INSERT INTO provider_documents
             (provider_id, doc_type, file_path, original_name, mime_type, size_bytes)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            provider.id,
            avatarRecord.doc_type,
            avatarRecord.file_path,
            avatarRecord.original_name,
            avatarRecord.mime_type,
            avatarRecord.size_bytes,
          ]
        );
      }

      for (const hour of hours) {
        await client.query(
          `INSERT INTO working_hours (provider_id, weekday, start_time, end_time)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (provider_id, weekday, start_time)
           DO UPDATE SET end_time = EXCLUDED.end_time`,
          [provider.id, hour.weekday, normalizeTime(hour.start_time), normalizeTime(hour.end_time)]
        );
      }

      return { user, provider };
    });
  } catch (err) {

    await Promise.all(allFiles.map((file) => removeUpload(`/uploads/${file.filename}`)));
    throw err;
  }

  res.status(201).json({
    data: {
      token: signToken(created.user),
      user: serialize.user(created.user),
      provider: {
        id: created.provider.id,
        business_name: created.provider.business_name,
        status: created.provider.status,
        message: 'تم إرسال طلبك، وهو الآن بانتظار موافقة الإدارة',
      },
    },
  });
}

async function myStatus(req, res) {
  const provider = await requireProvider(req.user.id);
  res.json({
    data: {
      provider_id: provider.id,
      business_name: provider.business_name,
      status: provider.status,
      rejection_reason: provider.rejection_reason,
      reviewed_at: provider.reviewed_at,
    },
  });
}

async function myProfile(req, res) {
  const provider = await requireProvider(req.user.id);

  const [documents, services, hours] = await Promise.all([
    db.query('SELECT * FROM provider_documents WHERE provider_id = $1 ORDER BY created_at', [provider.id]),
    db.query('SELECT * FROM services WHERE provider_id = $1 ORDER BY created_at DESC', [provider.id]),
    db.query('SELECT * FROM working_hours WHERE provider_id = $1 ORDER BY weekday, start_time', [
      provider.id,
    ]),
  ]);

  res.json({
    data: {
      provider: serialize.providerSelf(provider),
      documents: documents.rows.map(serialize.document),
      services: services.rows.map(serialize.service),
      working_hours: hours.rows.map(serialize.workingHour),
    },
  });
}

async function updateProfile(req, res) {
  const provider = await requireProvider(req.user.id);
  const body = req.body;

  const updates = [];
  const values = [];
  const push = (column, value) => {
    values.push(value);
    updates.push(`${column} = $${values.length}`);
  };

  if (body.business_name !== undefined) push('business_name', body.business_name);
  if (body.description !== undefined) push('description', body.description);
  if (body.city !== undefined) push('city', body.city);
  if (body.address !== undefined) push('address', body.address);
  if (body.service_areas !== undefined) push('service_areas', body.service_areas);
  if (body.latitude !== undefined) push('latitude', body.latitude);
  if (body.longitude !== undefined) push('longitude', body.longitude);

  if (body.category_id !== undefined || body.category !== undefined) {
    const categoryId = await resolveCategoryId(db, {
      categoryId: body.category_id,
      categoryName: body.category,
    });
    push('category_id', categoryId);
  }

  values.push(provider.id);
  await db.query(
    `UPDATE providers SET ${updates.join(', ')}, updated_at = now() WHERE id = $${values.length}`,
    values
  );

  const updated = await requireProvider(req.user.id);
  res.json({ data: { provider: serialize.providerSelf(updated) } });
}

async function listServices(req, res) {
  const provider = await requireProvider(req.user.id);
  const { rows } = await db.query(
    'SELECT * FROM services WHERE provider_id = $1 ORDER BY created_at DESC',
    [provider.id]
  );
  res.json({ data: { services: rows.map(serialize.service) } });
}

async function assertSubcategory(subcategoryId, categoryId) {
  if (!subcategoryId) return null;
  const { rowCount } = await db.query(
    'SELECT 1 FROM subcategories WHERE id = $1 AND category_id = $2 AND is_active',
    [subcategoryId, categoryId]
  );
  if (!rowCount) throw badRequest('SUBCATEGORY_NOT_FOUND', 'القسم الفرعي مش تابع لقسمك');
  return subcategoryId;
}

async function createService(req, res) {
  const provider = await requireProvider(req.user.id);
  const {
    name,
    description,
    price,
    duration_minutes: duration,
    is_active: isActive,
    subcategory_id: subcategoryId,
  } = req.body;

  const subId = await assertSubcategory(subcategoryId, provider.category_id);

  let serviceName = (name || '').trim();
  if (!serviceName && subId) {
    const sub = await db.query('SELECT name FROM subcategories WHERE id = $1', [subId]);
    serviceName = (sub.rows[0] && sub.rows[0].name ? sub.rows[0].name : '').trim();
  }
  if (!serviceName) throw badRequest('NAME_REQUIRED', 'اسم الخدمة مطلوب');

  const imagePath = req.file ? fileUrl(req.file) : null;

  const { rows } = await db.query(
    `INSERT INTO services (provider_id, name, description, price, duration_minutes, is_active, subcategory_id, image_path)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING *`,
    [provider.id, serviceName, description || null, price, duration, isActive, subId, imagePath]
  );

  res.status(201).json({ data: { service: serialize.service(rows[0]) } });
}

async function updateService(req, res) {
  const provider = await requireProvider(req.user.id);
  const serviceId = Number(req.params.id);
  const body = req.body;

  const existing = await db.query('SELECT id FROM services WHERE id = $1 AND provider_id = $2', [
    serviceId,
    provider.id,
  ]);
  if (!existing.rowCount) throw notFound('الخدمة غير موجودة', 'SERVICE_NOT_FOUND');

  if (body.subcategory_id !== undefined && body.subcategory_id !== null) {
    await assertSubcategory(body.subcategory_id, provider.category_id);
  }

  const columns = {
    name: 'name',
    description: 'description',
    price: 'price',
    duration_minutes: 'duration_minutes',
    is_active: 'is_active',
    subcategory_id: 'subcategory_id',
  };

  if (req.file) body.image_path = fileUrl(req.file);

  const updates = [];
  const values = [];
  for (const [key, column] of Object.entries(columns)) {
    if (body[key] !== undefined) {
      values.push(body[key]);
      updates.push(`${column} = $${values.length}`);
    }
  }

  if (body.image_path !== undefined) {
    values.push(body.image_path);
    updates.push(`image_path = $${values.length}`);
  }

  values.push(serviceId, provider.id);
  const { rows } = await db.query(
    `UPDATE services SET ${updates.join(', ')}, updated_at = now()
      WHERE id = $${values.length - 1} AND provider_id = $${values.length}
      RETURNING *`,
    values
  );

  res.json({ data: { service: serialize.service(rows[0]) } });
}

async function deleteService(req, res) {
  const provider = await requireProvider(req.user.id);
  const serviceId = Number(req.params.id);

  const { rowCount } = await db.query('DELETE FROM services WHERE id = $1 AND provider_id = $2', [
    serviceId,
    provider.id,
  ]);
  if (!rowCount) throw notFound('الخدمة غير موجودة', 'SERVICE_NOT_FOUND');

  res.json({ data: { deleted: true, id: serviceId } });
}

async function listHours(req, res) {
  const provider = await requireProvider(req.user.id);
  const { rows } = await db.query(
    'SELECT * FROM working_hours WHERE provider_id = $1 ORDER BY weekday, start_time',
    [provider.id]
  );
  res.json({ data: { working_hours: rows.map(serialize.workingHour) } });
}

async function replaceHours(req, res) {
  const provider = await requireProvider(req.user.id);
  const hours = req.body.hours;
  assertNoOverlap(hours);

  const rows = await db.withTransaction(async (client) => {
    await client.query('DELETE FROM working_hours WHERE provider_id = $1', [provider.id]);
    for (const hour of hours) {
      await client.query(
        `INSERT INTO working_hours (provider_id, weekday, start_time, end_time)
         VALUES ($1, $2, $3, $4)`,
        [provider.id, hour.weekday, normalizeTime(hour.start_time), normalizeTime(hour.end_time)]
      );
    }
    const inserted = await client.query(
      'SELECT * FROM working_hours WHERE provider_id = $1 ORDER BY weekday, start_time',
      [provider.id]
    );
    return inserted.rows;
  });

  res.json({ data: { working_hours: rows.map(serialize.workingHour) } });
}

async function listRequests(req, res) {
  const provider = await requireProvider(req.user.id);
  const { status, page, limit } = req.valid.query;
  const offset = (page - 1) * limit;

  const params = [provider.id];
  let where = 'WHERE b.provider_id = $1';
  if (status) {
    params.push(status);
    where += ` AND b.status = $${params.length}`;
  }

  const countResult = await db.query(`SELECT count(*) AS total FROM bookings b ${where}`, params);
  const total = countResult.rows[0].total;

  const { rows } = await db.query(
    `SELECT b.*, p.business_name,
            EXISTS (SELECT 1 FROM reviews r WHERE r.booking_id = b.id) AS has_review
       FROM bookings b
       JOIN providers p ON p.id = b.provider_id
       ${where}
      ORDER BY b.created_at DESC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset]
  );

  res.json({ data: rows.map(serialize.booking), meta: serialize.pagination({ page, limit, total }) });
}

function statusNotice(to, booking, providerNote) {
  const service = booking.service_name || 'الخدمة';

  if (to === 'accepted') {
    return {
      type: 'booking_accepted',
      title: 'تم قبول حجزك',
      body: 'مقدم الخدمة قبل حجزك على "' + service + '"',
    };
  }
  if (to === 'rejected') {
    const reason = providerNote ? ': ' + providerNote : '';
    return {
      type: 'booking_rejected',
      title: 'الحجز اترفض',
      body: 'حجزك على "' + service + '" اترفض' + reason,
    };
  }
  if (to === 'completed') {
    return {
      type: 'booking_completed',
      title: 'الحجز اتأكد كمنتهي',
      body: 'الحجز على "' + service + '" خلص، تقدر تقيّم الخدمة دلوقتي',
    };
  }
  return null;
}

async function transitionBooking(req, res, { from, to, providerNote }) {
  const provider = await requireProvider(req.user.id);
  const bookingId = Number(req.params.id);
  const booking = await loadOwnBooking(provider.id, bookingId);

  if (!booking) throw notFound('الطلب غير موجود', 'BOOKING_NOT_FOUND');
  if (!from.includes(booking.status)) {
    throw conflict('INVALID_STATUS', `مينفعش تنفّذ الإجراء ده والطلب في حالة "${booking.status}"`);
  }

  await db.withTransaction(async (client) => {
    await client.query(
      `UPDATE bookings
          SET status = $1, provider_note = COALESCE($2, provider_note),
              responded_at = now(), updated_at = now()
        WHERE id = $3 AND provider_id = $4`,
      [to, providerNote ?? null, bookingId, provider.id]
    );

    const notice = statusNotice(to, booking, providerNote);
    if (notice) {
      await notifyUser(client, {
        userId: booking.customer_id,
        type: notice.type,
        title: notice.title,
        body: notice.body,
        data: { booking_id: bookingId, provider_id: provider.id },
      });
    }
  });

  const updated = await loadOwnBooking(provider.id, bookingId);
  res.json({ data: { booking: serialize.booking(updated) } });
}

async function acceptRequest(req, res) {
  await transitionBooking(req, res, { from: ['pending'], to: 'accepted' });
}

async function rejectRequest(req, res) {
  await transitionBooking(req, res, { from: ['pending'], to: 'rejected', providerNote: req.body.reason });
}

async function completeRequest(req, res) {
  await transitionBooking(req, res, { from: ['accepted'], to: 'completed' });
}

async function dashboard(req, res) {
  const provider = await requireProvider(req.user.id);
  const tz = require('../config').timezone;

  const [counts, upcoming, today, servicesCount, hoursCount] = await Promise.all([
    db.query('SELECT status, count(*) AS count FROM bookings WHERE provider_id = $1 GROUP BY status', [
      provider.id,
    ]),
    db.query(
      `SELECT b.*, p.business_name,
              EXISTS (SELECT 1 FROM reviews r WHERE r.booking_id = b.id) AS has_review
         FROM bookings b
         JOIN providers p ON p.id = b.provider_id
        WHERE b.provider_id = $1 AND b.status IN ('pending', 'accepted') AND b.scheduled_at >= now()
        ORDER BY b.scheduled_at ASC
        LIMIT 5`,
      [provider.id]
    ),
    db.query(
      `SELECT count(*) AS count
         FROM bookings
        WHERE provider_id = $1
          AND scheduled_at >= (date_trunc('day', now() AT TIME ZONE $2) AT TIME ZONE $2)
          AND scheduled_at <  ((date_trunc('day', now() AT TIME ZONE $2) + interval '1 day') AT TIME ZONE $2)`,
      [provider.id, tz]
    ),
    db.query('SELECT count(*) AS count FROM services WHERE provider_id = $1 AND is_active', [provider.id]),
    db.query('SELECT count(*) AS count FROM working_hours WHERE provider_id = $1', [provider.id]),
  ]);

  const summary = {
    pending: 0,
    accepted: 0,
    rejected: 0,
    completed: 0,
    cancelled: 0,
  };
  for (const row of counts.rows) summary[row.status] = row.count;

  res.json({
    data: {
      provider: serialize.providerSelf(provider),
      counts: { ...summary, today: today.rows[0].count },
      services_count: servicesCount.rows[0].count,
      working_hours_count: hoursCount.rows[0].count,
      upcoming: upcoming.rows.map(serialize.booking),
    },
  });
}

async function addDocuments(req, res) {
  const provider = await requireProvider(req.user.id);
  const files = req.files || [];
  if (!files.length) throw badRequest('NO_FILES', 'ارفع صورة واحدة على الأقل');

  const docTypes = req.body.document_types || [];
  const inserted = [];

  for (let i = 0; i < files.length; i += 1) {
    const record = fileRecord(files[i], docTypes[i] || 'other');
    const { rows } = await db.query(
      `INSERT INTO provider_documents
         (provider_id, doc_type, file_path, original_name, mime_type, size_bytes)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [
        provider.id,
        record.doc_type,
        record.file_path,
        record.original_name,
        record.mime_type,
        record.size_bytes,
      ]
    );
    inserted.push(rows[0]);
  }

  res.status(201).json({ data: { documents: inserted.map(serialize.document) } });
}

async function deleteDocument(req, res) {
  const provider = await requireProvider(req.user.id);
  const documentId = Number(req.params.id);

  const { rows } = await db.query(
    'DELETE FROM provider_documents WHERE id = $1 AND provider_id = $2 RETURNING file_path',
    [documentId, provider.id]
  );
  if (!rows[0]) throw notFound('المستند غير موجود', 'DOCUMENT_NOT_FOUND');

  await removeUpload(rows[0].file_path);
  res.json({ data: { deleted: true, id: documentId } });
}

module.exports = {
  apply,
  myStatus,
  myProfile,
  updateProfile,
  listServices,
  createService,
  updateService,
  deleteService,
  listHours,
  replaceHours,
  listRequests,
  acceptRequest,
  rejectRequest,
  completeRequest,
  dashboard,
  addDocuments,
  deleteDocument,
};
