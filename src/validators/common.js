'use strict';

const { z } = require('zod');
const { normalizePhone } = require('../utils/phone');
const { checkPassword, MIN_LENGTH, MAX_LENGTH } = require('../utils/passwordPolicy');
const { arrayLike, jsonLike, booleanLike, numberLike } = require('../utils/parse');

const phone = z
  .string()
  .trim()
  .min(6, 'رقم الهاتف مطلوب')
  .transform(normalizePhone)
  .refine((value) => /^\+?\d{8,15}$/.test(value), 'رقم الهاتف غير صحيح');

const password = z
  .string()
  .min(MIN_LENGTH, `كلمة المرور ${MIN_LENGTH} أحرف على الأقل`)
  .max(MAX_LENGTH, `كلمة المرور طويلة جداً (${MAX_LENGTH} حرف كحد أقصى)`);

function withPasswordPolicy(schema, fields) {
  const config = fields || {};
  const passwordField = config.passwordField || 'password';
  const phoneField = config.phoneField || 'phone';
  const emailField = config.emailField || 'email';
  return schema.superRefine((data, ctx) => {
    const result = checkPassword(data[passwordField], {
      phone: data[phoneField],
      email: data[emailField],
    });
    if (!result.ok) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [passwordField],
        message: result.message,
      });
    }
  });
}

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
  withPasswordPolicy,
  workingHour,
  arrayLike,
  jsonLike,
  booleanLike,
  numberLike,
};
