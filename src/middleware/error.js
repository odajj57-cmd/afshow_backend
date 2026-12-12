'use strict';

const multer = require('multer');
const { ApiError } = require('../errors');
const config = require('../config');

function notFoundHandler(req, res) {
  res.status(404).json({ error: { code: 'ROUTE_NOT_FOUND', message: 'المسار غير موجود' } });
}

function send(res, status, code, message, details) {
  const body = { error: { code, message } };
  if (details) body.error.details = details;
  res.status(status).json(body);
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  if (err instanceof ApiError) {
    return send(res, err.status, err.code, err.message, err.details);
  }

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return send(res, 400, 'FILE_TOO_LARGE', `حجم الملف أكبر من ${config.uploadMaxMb} ميجا`);
    }
    if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
      return send(res, 400, 'TOO_MANY_FILES', `الحد الأقصى ${config.uploadMaxFiles} ملفات في المرة`);
    }
    return send(res, 400, 'UPLOAD_ERROR', 'فشل رفع الملف');
  }

  // أخطاء قاعدة البيانات
  if (err && typeof err.code === 'string') {
    const constraint = err.constraint || '';
    if (err.code === '23505') {
      if (constraint.includes('bookings_active_slot')) {
        return send(res, 409, 'SLOT_TAKEN', 'هذا الميعاد محجوز بالفعل، اختر ميعاداً آخر');
      }
      if (constraint.includes('users_phone')) {
        return send(res, 409, 'PHONE_TAKEN', 'رقم الهاتف مسجل بالفعل');
      }
      if (constraint.includes('users_email')) {
        return send(res, 409, 'EMAIL_TAKEN', 'البريد الإلكتروني مسجل بالفعل');
      }
      if (constraint.includes('reviews_booking_id')) {
        return send(res, 409, 'ALREADY_REVIEWED', 'تم تقييم هذا الحجز بالفعل');
      }
      return send(res, 409, 'DUPLICATE', 'هذه القيمة مسجلة بالفعل');
    }
    if (err.code === '23503') {
      return send(res, 400, 'INVALID_REFERENCE', 'عنصر مرتبط غير موجود');
    }
    if (err.code === '23514') {
      return send(res, 400, 'INVALID_DATA', 'قيمة غير مسموح بها');
    }
    if (err.code === '22P02') {
      return send(res, 400, 'INVALID_ID', 'معرّف غير صحيح');
    }
  }

  console.error('[error]', err);
  return send(res, 500, 'INTERNAL_ERROR', 'حدث خطأ غير متوقع في السيرفر');
}

module.exports = { notFoundHandler, errorHandler };
