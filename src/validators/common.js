'use strict';

const { z } = require('zod');
const { normalizePhone } = require('../utils/phone');
const { arrayLike, jsonLike, booleanLike, numberLike } = require('../utils/parse');

const phone = z
  .string()
  .trim()
  .min(6, 'رقم الهاتف مطلوب')
  .transform(normalizePhone)
  .refine((value) => /^\+?\d{8,15}$/.test(value), 'رقم الهاتف غير صحيح');

const password = z
  .string()
  .min(6, 'كلمة المرور 6 أحرف على الأقل')
  .max(72, 'كلمة المرور طويلة جداً (72 حرف كحد أقصى)');

const email = z
  .string()
  .trim()
  .email('البريد الإلكتروني غير صحيح')
  .max(120)
  .optional()
  .or(z.literal(''))
  .transform((value) => (value ? value : null));

const pagination = z.object({
  page: z.preprocess(numberLike, z.number().int().min(1).default(1)),
  limit: z.preprocess(numberLike, z.number().int().min(1).max(50).default(20)),
});

const idParam = z.object({
  id: z.preprocess(numberLike, z.number().int().positive('معرّف غير صحيح')),
});

const timePattern = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;

const workingHour = z
  .object({
    weekday: z.preprocess(
      numberLike,
      z.number().int().min(0, 'اليوم لازم يكون من 0 (الأحد) لـ 6 (السبت)').max(6)
    ),
    start_time: z.string().regex(timePattern, 'صيغة وقت البداية غير صحيحة (HH:MM)'),
    end_time: z.string().regex(timePattern, 'صيغة وقت النهاية غير صحيحة (HH:MM)'),
  })
  .refine((hour) => hour.end_time > hour.start_time, {
    message: 'وقت النهاية لازم يكون بعد وقت البداية',
    path: ['end_time'],
  });

module.exports = {
  z,
  phone,
  password,
  email,
  pagination,
  idParam,
  workingHour,
  arrayLike,
  jsonLike,
  booleanLike,
  numberLike,
};
