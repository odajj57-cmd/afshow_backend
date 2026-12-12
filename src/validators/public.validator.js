'use strict';

const { z, pagination, numberLike } = require('./common');

const listProvidersQuerySchema = pagination.extend({
  q: z.string().trim().max(80).optional(),
  category: z.string().trim().max(60).optional(),
  subcategory: z.preprocess(numberLike, z.number().int().positive().optional()),
  city: z.string().trim().max(80).optional(),
  sort: z.enum(['rating', 'price_asc', 'price_desc', 'newest']).optional(),
});

const listServicesQuerySchema = pagination.extend({
  sort: z.enum(['rating', 'price_asc', 'price_desc', 'newest']).optional(),
});

const searchQuerySchema = pagination.extend({
  q: z.string().trim().min(1, 'اكتب كلمة للبحث').max(80, 'كلمة البحث طويلة جداً'),
  sort: z.enum(['rating', 'price_asc', 'price_desc', 'newest']).optional(),
});

const availabilityQuerySchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'التاريخ لازم يكون بصيغة YYYY-MM-DD')
    .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)), 'تاريخ غير صحيح'),
  service_id: z.preprocess(numberLike, z.number().int().positive().optional()),
});

const providerIdParam = z.object({
  id: z.preprocess(numberLike, z.number().int().positive('معرّف غير صحيح')),
});

module.exports = {
  listProvidersQuerySchema,
  listServicesQuerySchema,
  searchQuerySchema,
  availabilityQuerySchema,
  providerIdParam,
};
