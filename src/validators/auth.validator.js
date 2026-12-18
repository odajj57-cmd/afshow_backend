'use strict';

const { z, phone, password, email, withPasswordPolicy } = require('./common');

const registerSchema = withPasswordPolicy(
  z.object({
    name: z.string().trim().min(2, 'الاسم مطلوب (حرفين على الأقل)').max(80, 'الاسم طويل جداً'),
    phone,
    email,
    password,
  })
);

const loginSchema = z.object({
  phone: z
    .string()
    .trim()
    .min(6, 'رقم الهاتف مطلوب')
    .transform((value) => value.replace(/[\s\-()]/g, '')),
  password: z.string().min(1, 'كلمة المرور مطلوبة'),
});

const optionalEmail = z
  .string()
  .trim()
  .email('البريد الإلكتروني غير صحيح')
  .max(120)
  .optional()
  .or(z.literal(''))
  .transform((value) => (value === undefined ? undefined : value ? value : null));

const updateMeSchema = z
  .object({
    name: z.string().trim().min(2, 'الاسم مطلوب (حرفين على الأقل)').max(80).optional(),
    email: optionalEmail,
  })
  .refine((data) => data.name !== undefined || data.email !== undefined, {
    message: 'مفيش بيانات للتحديث',
  });

const changePasswordSchema = withPasswordPolicy(
  z.object({
    current_password: z.string().min(1, 'كلمة المرور الحالية مطلوبة'),
    new_password: password,
  }),
  { passwordField: 'new_password', phoneField: '__phone', emailField: '__email' }
);

const googleSchema = z.object({
  id_token: z.string().trim().min(20, 'رمز جوجل مطلوب'),
});

const otpRequestSchema = z.object({
  phone: z
    .string()
    .trim()
    .min(6, 'رقم الهاتف مطلوب')
    .transform((value) => value.replace(/[\s\-()]/g, '')),
  purpose: z.enum(['login', 'register']).default('login'),
});

const otpVerifySchema = z.object({
  phone: z
    .string()
    .trim()
    .min(6, 'رقم الهاتف مطلوب')
    .transform((value) => value.replace(/[\s\-()]/g, '')),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'الكود 6 أرقام'),
  purpose: z.enum(['login', 'register']).default('login'),
});

module.exports = {
  registerSchema,
  loginSchema,
  updateMeSchema,
  changePasswordSchema,
  googleSchema,
  otpRequestSchema,
  otpVerifySchema,
};
