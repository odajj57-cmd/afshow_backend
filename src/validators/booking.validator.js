'use strict';

const { z, pagination, numberLike } = require('./common');

const createBookingSchema = z.object({
  provider_id: z.preprocess(numberLike, z.number().int().positive('مقدم الخدمة مطلوب')),
  service_id: z.preprocess(numberLike, z.number().int().positive('الخدمة مطلوبة')),
  scheduled_at: z.string().min(1, 'الميعاد مطلوب'),
  customer_name: z.string().trim().min(2, 'الاسم مطلوب').max(80).optional(),
  customer_phone: z.string().trim().min(6, 'رقم الهاتف مطلوب').max(20).optional(),
  notes: z.string().trim().max(500, 'الملاحظات طويلة جداً').optional(),
});

const listBookingsQuerySchema = pagination.extend({
  status: z.enum(['pending', 'accepted', 'rejected', 'completed', 'cancelled']).optional(),
});

const reviewSchema = z.object({
  rating: z.preprocess(
    numberLike,
    z.number().int().min(1, 'التقييم من 1 لـ 5').max(5, 'التقييم من 1 لـ 5')
  ),
  comment: z.string().trim().max(500, 'التعليق طويل جداً').optional(),
});

module.exports = { createBookingSchema, listBookingsQuerySchema, reviewSchema };
