'use strict';

const crypto = require('crypto');

const bcrypt = require('bcryptjs');

const config = require('../config');
const db = require('../db');
const { signToken } = require('../utils/jwt');
const { checkPassword } = require('../utils/passwordPolicy');
const serialize = require('../utils/serialize');
const { ApiError, conflict, unauthorized, forbidden, notFound, badRequest } = require('../errors');

const BCRYPT_ROUNDS = 10;

async function findProviderSummary(userId) {
  const { rows } = await db.query(
    `SELECT id, business_name, status, rejection_reason, rating_avg, rating_count
       FROM providers WHERE user_id = $1`,
    [userId]
  );
  if (!rows[0]) return null;
  const row = rows[0];
  return {
    id: row.id,
    business_name: row.business_name,
    status: row.status,
    rejection_reason: row.rejection_reason,
    rating_avg: row.rating_avg,
    rating_count: row.rating_count,
  };
}

async function register(req, res) {
  const { name, phone, email, password } = req.body;

  const phoneTaken = await db.query('SELECT 1 FROM users WHERE phone = $1', [phone]);
  if (phoneTaken.rowCount) {
    throw conflict('PHONE_TAKEN', 'رقم الهاتف مسجل بالفعل، جرّب تسجيل الدخول');
  }
  if (email) {
    const emailTaken = await db.query('SELECT 1 FROM users WHERE lower(email) = lower($1)', [email]);
    if (emailTaken.rowCount) throw conflict('EMAIL_TAKEN', 'البريد الإلكتروني مسجل بالفعل');
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const { rows } = await db.query(
    `INSERT INTO users (role, name, phone, email, password_hash)
     VALUES ('customer', $1, $2, $3, $4)
     RETURNING id, role, name, phone, email, created_at`,
    [name, phone, email, passwordHash]
  );

  const user = rows[0];
  res.status(201).json({ data: { token: signToken(user), user: serialize.user(user) } });
}

async function registerFailedLogin(userId) {
  const { maxFailures, windowMinutes, lockMinutes } = config.lockout;

  const { rows } = await db.query(
    `UPDATE users
        SET failed_login_count = CASE
              WHEN last_failed_login_at IS NULL
                OR last_failed_login_at < now() - ($2 * interval '1 minute') THEN 1
              ELSE failed_login_count + 1
            END,
            last_failed_login_at = now()
      WHERE id = $1
      RETURNING failed_login_count`,
    [userId, windowMinutes]
  );

  const failures = rows[0] ? Number(rows[0].failed_login_count) : 0;
  if (failures < maxFailures) return null;

  await db.query(
    `UPDATE users
        SET locked_until = now() + ($2 * interval '1 minute'),
            failed_login_count = 0
      WHERE id = $1`,
    [userId, lockMinutes]
  );

  return lockMinutes;
}

async function login(req, res) {
  const { phone, password } = req.body;

  const { rows } = await db.query(
    `SELECT id, role, name, phone, email, password_hash, is_active, locked_until
       FROM users WHERE phone = $1`,
    [phone]
  );
  const user = rows[0];

  if (user && user.locked_until && new Date(user.locked_until).getTime() > Date.now()) {
    const minutes = Math.max(
      1,
      Math.ceil((new Date(user.locked_until).getTime() - Date.now()) / 60000)
    );
    throw new ApiError(
      423,
      'ACCOUNT_LOCKED',
      `الحساب مقفول مؤقتاً بعد محاولات دخول خاطئة. حاول تاني بعد ${minutes} دقيقة أو تواصل مع الدعم`
    );
  }

  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    if (user) {
      const lockedMinutes = await registerFailedLogin(user.id);
      if (lockedMinutes) {
        throw new ApiError(
          423,
          'ACCOUNT_LOCKED',
          `تم قفل الحساب ${lockedMinutes} دقيقة بعد محاولات دخول خاطئة كثيرة. تواصل مع الدعم لو مش إنت`
        );
      }
    }
    throw unauthorized('رقم الهاتف أو كلمة المرور غير صحيحة', 'INVALID_CREDENTIALS');
  }

  if (!user.is_active) {
    throw forbidden('الحساب موقوف، تواصل مع الدعم', 'ACCOUNT_DISABLED');
  }

  await db.query(
    'UPDATE users SET failed_login_count = 0, locked_until = NULL, last_failed_login_at = NULL WHERE id = $1',
    [user.id]
  );

  const provider = user.role === 'provider' ? await findProviderSummary(user.id) : null;
  res.json({ data: { token: signToken(user), user: serialize.user(user), provider } });
}

let googleClient = null;

function getGoogleClient() {
  if (!googleClient) {
    const { OAuth2Client } = require('google-auth-library');
    googleClient = new OAuth2Client(config.google.clientId);
  }
  return googleClient;
}

async function googleLogin(req, res) {
  const idToken = req.body.id_token;

  let payload;
  try {
    const ticket = await getGoogleClient().verifyIdToken({
      idToken,
      audience: config.google.clientId,
    });
    payload = ticket.getPayload();
  } catch (error) {
    throw unauthorized('تعذر التحقق من حساب جوجل، جرّب تاني', 'GOOGLE_TOKEN_INVALID');
  }

  const subject = payload && payload.sub;
  const email = payload && payload.email;
  const emailVerified = payload && payload.email_verified;

  if (!subject || !email || !emailVerified) {
    throw unauthorized('حساب جوجل مش موثّق، جرّب حساب تاني', 'GOOGLE_EMAIL_UNVERIFIED');
  }

  const bySubject = await db.query(
    `SELECT id, role, name, phone, email, password_hash, is_active, google_subject
       FROM users WHERE google_subject = $1`,
    [subject]
  );

  let user = bySubject.rows[0];

  if (!user) {
    const byEmail = await db.query(
      `SELECT id, role, name, phone, email, password_hash, is_active, google_subject
         FROM users WHERE lower(email) = lower($1) ORDER BY id LIMIT 1`,
      [email]
    );
    user = byEmail.rows[0];

    if (user) {
      if (user.google_subject && user.google_subject !== subject) {
        throw conflict('EMAIL_TAKEN', 'البريد الإلكتروني مربوط بحساب جوجل تاني');
      }
      await db.query('UPDATE users SET google_subject = $1, updated_at = now() WHERE id = $2', [
        subject,
        user.id,
      ]);
      user.google_subject = subject;
    }
  }

  if (!user) {
    const name = (payload.name || email.split('@')[0] || 'عميل جديد').trim();
    const passwordHash = await bcrypt.hash(crypto.randomUUID(), BCRYPT_ROUNDS);

    const inserted = await db.query(
      `INSERT INTO users (role, name, email, password_hash, google_subject)
       VALUES ('customer', $1, $2, $3, $4)
       RETURNING id, role, name, phone, email, is_active`,
      [name, email, passwordHash, subject]
    );
    user = inserted.rows[0];
  }

  if (!user.is_active) throw forbidden('الحساب موقوف، تواصل مع الدعم', 'ACCOUNT_DISABLED');

  const provider = user.role === 'provider' ? await findProviderSummary(user.id) : null;
  res.json({ data: { token: signToken(user), user: serialize.user(user), provider } });
}

async function me(req, res) {
  const provider = req.user.role === 'provider' ? await findProviderSummary(req.user.id) : null;
  res.json({ data: { user: serialize.user(req.user), provider } });
}

async function updateMe(req, res) {
  const { name, email } = req.body;
  const updates = [];
  const values = [];

  if (name !== undefined) {
    values.push(name);
    updates.push(`name = $${values.length}`);
  }
  if (email !== undefined) {
    if (email) {
      const taken = await db.query(
        'SELECT 1 FROM users WHERE lower(email) = lower($1) AND id <> $2',
        [email, req.user.id]
      );
      if (taken.rowCount) throw conflict('EMAIL_TAKEN', 'البريد الإلكتروني مسجل بالفعل');
    }
    values.push(email);
    updates.push(`email = $${values.length}`);
  }

  values.push(req.user.id);
  const { rows } = await db.query(
    `UPDATE users SET ${updates.join(', ')}, updated_at = now()
      WHERE id = $${values.length}
      RETURNING id, role, name, phone, email, created_at`,
    values
  );

  res.json({ data: { user: serialize.user(rows[0]) } });
}

async function changePassword(req, res) {
  const { current_password: currentPassword, new_password: newPassword } = req.body;

  const { rows } = await db.query(
    'SELECT password_hash, phone, email FROM users WHERE id = $1',
    [req.user.id]
  );
  if (!rows[0]) throw notFound('الحساب غير موجود', 'ACCOUNT_NOT_FOUND');

  const matches = await bcrypt.compare(currentPassword, rows[0].password_hash);
  if (!matches) throw badRequest('WRONG_PASSWORD', 'كلمة المرور الحالية غير صحيحة');

  const policy = checkPassword(newPassword, { phone: rows[0].phone, email: rows[0].email });
  if (!policy.ok) throw badRequest('WEAK_PASSWORD', policy.message);

  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  await db.query('UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2', [
    passwordHash,
    req.user.id,
  ]);

  res.json({ data: { message: 'تم تغيير كلمة المرور' } });
}

module.exports = { register, login, googleLogin, me, updateMe, changePassword };
