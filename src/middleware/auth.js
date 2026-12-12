'use strict';

const db = require('../db');
const { verifyToken } = require('../utils/jwt');
const { unauthorized, forbidden } = require('../errors');

function readToken(req) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (!token || scheme.toLowerCase() !== 'bearer') return null;
  return token.trim();
}

// يتأكد إن التوكن سليم وإن الحساب لسه موجود ومفعّل
async function authenticate(req, res, next) {
  try {
    const token = readToken(req);
    if (!token) throw unauthorized('مطلوب تسجيل الدخول', 'NO_TOKEN');

    let payload;
    try {
      payload = verifyToken(token);
    } catch {
      throw unauthorized('الجلسة انتهت، سجّل الدخول من جديد', 'INVALID_TOKEN');
    }

    const { rows } = await db.query(
      'SELECT id, role, name, phone, email, is_active FROM users WHERE id = $1',
      [payload.sub]
    );
    const user = rows[0];
    if (!user) throw unauthorized('الحساب غير موجود', 'ACCOUNT_NOT_FOUND');
    if (!user.is_active) throw forbidden('الحساب موقوف، تواصل مع الدعم', 'ACCOUNT_DISABLED');

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(unauthorized());
    if (!roles.includes(req.user.role)) {
      return next(forbidden(`هذا الإجراء متاح لـ: ${roles.join(' / ')}`, 'WRONG_ROLE'));
    }
    next();
  };
}

// يقرأ التوكن لو موجود لكن مبيجبرش عليه (مفيد في مسارات عامة)
async function optionalAuth(req, res, next) {
  const token = readToken(req);
  if (!token) return next();
  try {
    const payload = verifyToken(token);
    const { rows } = await db.query(
      'SELECT id, role, name, phone, email, is_active FROM users WHERE id = $1',
      [payload.sub]
    );
    if (rows[0] && rows[0].is_active) req.user = rows[0];
    next();
  } catch {
    next();
  }
}

module.exports = { authenticate, requireRole, optionalAuth };
