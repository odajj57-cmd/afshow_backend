'use strict';

const { z, pagination, numberLike, booleanLike } = require('./common');

const customersQuerySchema = pagination.extend({
  q: z.string().trim().max(80).optional(),
});

const servicesQuerySchema = pagination.extend({
  q: z.string().trim().max(80).optional(),
  active: z.preprocess(booleanLike, z.boolean().optional()),
});

const revenueQuerySchema = z.object({
  months: z.preprocess(numberLike, z.number().int().min(1).max(24).default(6)),
});

const settingsSchema = z.object({
  platform_name: z.string().trim().min(1, 'اسم المنصة مطلوب').max(80),
  support_phone: z.string().trim().max(30).optional().default(''),
  support_email: z.string().trim().max(120).optional().default(''),
  commission_percent: z.preprocess(numberLike, z.number().min(0).max(100)),
  weekly_transfer_day: z.preprocess(numberLike, z.number().int().min(0).max(6).default(1)),
  maintenance_mode: z.preprocess(booleanLike, z.boolean().default(false)),
  payments_mada: z.preprocess(booleanLike, z.boolean().default(true)),
  payments_cards: z.preprocess(booleanLike, z.boolean().default(true)),
  payments_apple_pay: z.preprocess(booleanLike, z.boolean().default(true)),
  payments_cash: z.preprocess(booleanLike, z.boolean().default(true)),
  notify_bookings: z.preprocess(booleanLike, z.boolean().default(true)),
  notify_payments: z.preprocess(booleanLike, z.boolean().default(true)),
  notify_messages: z.preprocess(booleanLike, z.boolean().default(true)),
});

const categorySchema = z.object({
  name: z.string().trim().min(2, 'اسم القسم مطلوب').max(80),
});

const payoutSchema = z.object({
  account_holder: z.string().trim().max(120).optional().default(''),
  bank_name: z.string().trim().max(120).optional().default(''),
  iban: z.string().trim().max(64).optional().default(''),
});

const transferSchema = z.object({
  amount: z.preprocess(numberLike, z.number().positive('المبلغ لازم يكون أكبر من صفر')),
  note: z.string().trim().max(200).optional().default(''),
});

module.exports = {
  categorySchema,
  customersQuerySchema,
  servicesQuerySchema,
  revenueQuerySchema,
  settingsSchema,
  payoutSchema,
  transferSchema,
};
