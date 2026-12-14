'use strict';

const { z, pagination, numberLike } = require('./common');

const applicationsQuerySchema = pagination.extend({
  status: z.enum(['pending', 'approved', 'rejected']).optional(),
  q: z.string().trim().max(80).optional(),
});

const bookingsQuerySchema = pagination.extend({
  status: z.enum(['pending', 'accepted', 'rejected', 'completed', 'cancelled']).optional(),
  from: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'صيغة التاريخ غير صحيحة').optional(),
  to: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'صيغة التاريخ غير صحيحة').optional(),
  provider_id: z.preprocess(numberLike, z.number().int().positive().optional()),
  customer_id: z.preprocess(numberLike, z.number().int().positive().optional()),
});

const rejectProviderSchema = z.object({
  reason: z.string().trim().min(3, 'سبب الرفض مطلوب').max(500, 'السبب طويل جداً'),
});

const userStatusSchema = z.object({
  is_active: z.preprocess(
    (value) => (typeof value === 'string' ? value === 'true' || value === '1' : value),
    z.boolean()
  ),
});

module.exports = { applicationsQuerySchema, bookingsQuerySchema, rejectProviderSchema, userStatusSchema };
