'use strict';

const bcrypt = require('bcryptjs');

const db = require('../db');
const { signToken } = require('../utils/jwt');
const serialize = require('../utils/serialize');
const { conflict, unauthorized, forbidden, notFound, badRequest } = require('../errors');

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

// POST /api/auth/register  (تسجيل عميل جديد)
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

// POST /api/auth/login  (تسجيل الدخول برقم الهاتف)
async function login(req, res) {
  const { phone, password } = req.body;

  const { rows } = await db.query(
    `SELECT id, role, name, phone, email, password_hash, is_active
       FROM users WHERE phone = $1`,
    [phone]
  );
  const user = rows[0];

  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    throw unauthorized('رقم الهاتف أو كلمة المرور غير صحيحة', 'INVALID_CREDENTIALS');
  }
  if (!user.is_active) {
    throw forbidden('الحساب موقوف، تواصل مع الدعم', 'ACCOUNT_DISABLED');
  }

  const provider = user.role === 'provider' ? await findProviderSummary(user.id) : null;
  res.json({ data: { token: signToken(user), user: serialize.user(user), provider } });
}

// GET /api/auth/me
async function me(req, res) {
  const provider = req.user.role === 'provider' ? await findProviderSummary(req.user.id) : null;
  res.json({ data: { user: serialize.user(req.user), provider } });
}

// PATCH /api/auth/me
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

// POST /api/auth/change-password
async function changePassword(req, res) {
  const { current_password: currentPassword, new_password: newPassword } = req.body;

  const { rows } = await db.query('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
  if (!rows[0]) throw notFound('الحساب غير موجود', 'ACCOUNT_NOT_FOUND');

  const matches = await bcrypt.compare(currentPassword, rows[0].password_hash);
  if (!matches) throw badRequest('WRONG_PASSWORD', 'كلمة المرور الحالية غير صحيحة');

  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  await db.query('UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2', [
    passwordHash,
    req.user.id,
  ]);

  res.json({ data: { message: 'تم تغيير كلمة المرور' } });
}

module.exports = { register, login, me, updateMe, changePassword };
