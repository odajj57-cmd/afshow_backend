'use strict';

const crypto = require('crypto');

const config = require('../config');
const db = require('../db');
const sms = require('../services/sms.provider');
const { signToken } = require('../utils/jwt');
const serialize = require('../utils/serialize');
const { badRequest, unauthorized, forbidden, notFound, ApiError } = require('../errors');

function hashCode(phone, code) {
  return crypto
    .createHmac('sha256', config.otp.pepper)
    .update(`${phone}:${code}`)
    .digest('hex');
}

function generateCode() {
  const max = 10 ** config.otp.length;
  return String(crypto.randomInt(0, max)).padStart(config.otp.length, '0');
}

function safeEqual(left, right) {
  const a = Buffer.from(String(left));
  const b = Buffer.from(String(right));
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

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

async function requestCode(req, res) {
  const { phone, purpose } = req.body;
  const ip = req.ip || '';

  const recent = await db.query(
    `SELECT count(*) AS total, max(created_at) AS last_at
       FROM phone_verifications
      WHERE phone = $1 AND created_at > now() - interval '1 hour'`,
    [phone]
  );
  if (Number(recent.rows[0].total) >= config.otp.maxPerPhonePerHour) {
    throw new ApiError(429, 'OTP_PHONE_LIMIT', 'طلبت كود كتير لنفس الرقم، جرّب بعد ساعة');
  }

  const lastAt = recent.rows[0].last_at ? new Date(recent.rows[0].last_at).getTime() : 0;
  const cooldownLeft = config.otp.cooldownSeconds * 1000 - (Date.now() - lastAt);
  if (cooldownLeft > 0) {
    throw new ApiError(
      429,
      'OTP_COOLDOWN',
      `استنى ${Math.ceil(cooldownLeft / 1000)} ثانية قبل ما تطلب كود جديد`
    );
  }

  if (ip) {
    const perIp = await db.query(
      `SELECT count(*) AS total FROM phone_verifications
        WHERE ip = $1 AND created_at > now() - interval '1 hour'`,
      [ip]
    );
    if (Number(perIp.rows[0].total) >= config.otp.maxPerIpPerHour) {
      throw new ApiError(429, 'OTP_IP_LIMIT', 'محاولات كثيرة من نفس الشبكة، جرّب بعد شوية');
    }
  }

  if (purpose === 'login') {
    const existing = await db.query('SELECT is_active FROM users WHERE phone = $1', [phone]);
    if (!existing.rowCount) {
      throw notFound('مفيش حساب بالرقم ده، سجّل الأول', 'PHONE_NOT_REGISTERED');
    }
    if (!existing.rows[0].is_active) {
      throw forbidden('الحساب موقوف، تواصل مع الدعم', 'ACCOUNT_DISABLED');
    }
  }

  const code = generateCode();
  const codeHash = hashCode(phone, code);

  await db.query(
    `UPDATE phone_verifications
        SET consumed_at = now()
      WHERE phone = $1 AND purpose = $2 AND consumed_at IS NULL`,
    [phone, purpose]
  );

  const inserted = await db.query(
    `INSERT INTO phone_verifications (phone, code_hash, purpose, ip, expires_at)
     VALUES ($1, $2, $3, $4, now() + ($5 * interval '1 second'))
     RETURNING id, expires_at`,
    [phone, codeHash, purpose, ip, config.otp.ttlSeconds]
  );

  await sms.send(phone, code);

  const payload = {
    sent: true,
    phone,
    purpose,
    expires_in: config.otp.ttlSeconds,
    resend_after: config.otp.cooldownSeconds,
    request_id: inserted.rows[0].id,
  };
  if (config.otp.devShowCode) payload.code = code;

  res.status(201).json({ data: payload });
}

async function verifyCode(req, res) {
  const { phone, code, purpose } = req.body;

  const { rows } = await db.query(
    `SELECT id, code_hash, attempts, expires_at, consumed_at
       FROM phone_verifications
      WHERE phone = $1 AND purpose = $2 AND consumed_at IS NULL
      ORDER BY created_at DESC
      LIMIT 1`,
    [phone, purpose]
  );

  const record = rows[0];
  if (!record) throw badRequest('OTP_NOT_FOUND', 'مفيش كود شغال للرقم ده، اطلب كود جديد');
  if (new Date(record.expires_at).getTime() <= Date.now()) {
    await db.query('UPDATE phone_verifications SET consumed_at = now() WHERE id = $1', [record.id]);
    throw badRequest('OTP_EXPIRED', 'الكود انتهت صلاحيته، اطلب كود جديد');
  }
  if (Number(record.attempts) >= config.otp.maxAttempts) {
    await db.query('UPDATE phone_verifications SET consumed_at = now() WHERE id = $1', [record.id]);
    throw new ApiError(429, 'OTP_ATTEMPTS', 'عدد المحاولات خلص، اطلب كود جديد');
  }

  if (!safeEqual(record.code_hash, hashCode(phone, code))) {
    const updated = await db.query(
      `UPDATE phone_verifications SET attempts = attempts + 1 WHERE id = $1
       RETURNING attempts`,
      [record.id]
    );
    const left = Math.max(0, config.otp.maxAttempts - Number(updated.rows[0].attempts));
    if (left === 0) {
      await db.query('UPDATE phone_verifications SET consumed_at = now() WHERE id = $1', [record.id]);
      throw new ApiError(429, 'OTP_ATTEMPTS', 'عدد المحاولات خلص، اطلب كود جديد');
    }
    throw unauthorized(`الكود غلط، فاضل ${left} محاولة`, 'OTP_INVALID');
  }

  await db.query('UPDATE phone_verifications SET consumed_at = now() WHERE id = $1', [record.id]);

  const userResult = await db.query(
    `SELECT id, role, name, phone, email, is_active FROM users WHERE phone = $1`,
    [phone]
  );
  const user = userResult.rows[0];
  if (!user) throw notFound('مفيش حساب بالرقم ده، سجّل الأول', 'PHONE_NOT_REGISTERED');
  if (!user.is_active) throw forbidden('الحساب موقوف، تواصل مع الدعم', 'ACCOUNT_DISABLED');

  const provider = user.role === 'provider' ? await findProviderSummary(user.id) : null;
  res.json({ data: { token: signToken(user), user: serialize.user(user), provider } });
}

module.exports = { requestCode, verifyCode };
