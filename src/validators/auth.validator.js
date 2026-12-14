'use strict';

const { z, phone, password, email } = require('./common');

const registerSchema = z.object({
  name: z.string().trim().min(2, 'الاسم مطلوب (حرفين على الأقل)').max(80, 'الاسم طويل جداً'),
  phone,
  email,
  password,
});

const loginSchema = z.object({
  phone: z
    .string()
    .trim()
    .min(6, 'رقم الهاتف مطلوب')
    .transform((value) => value.replace(/[\s\-()]/g, '')),
  password: z.string().min(1, 'كلمة المرور مطلوبة'),
});

const updateMeSchema = z
  .object({
    name: z.string().trim().min(2, 'الاسم مطلوب (حرفين على الأقل)').max(80).optional(),
    email,
  })
  .refine((data) => data.name !== undefined || data.email !== undefined, {
    message: 'مفيش بيانات للتحديث',
  });

const changePasswordSchema = z.object({
  current_password: z.string().min(1, 'كلمة المرور الحالية مطلوبة'),
  new_password: password,
});

const googleSchema = z.object({
  id_token: z.string().trim().min(20, 'رمز جوجل مطلوب'),
});

module.exports = { registerSchema, loginSchema, updateMeSchema, changePasswordSchema, googleSchema };
