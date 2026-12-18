'use strict';

const { z, phone, password, email, workingHour, arrayLike, jsonLike, booleanLike, numberLike, withPasswordPolicy } = require('./common');

const DOC_TYPES = [
  'id_card',
  'commercial_register',
  'license',
  'shop_photo',
  'portfolio',
  'profile_photo',
  'other',
];

const documentTypes = z.preprocess(
  arrayLike,
  z.array(z.enum(DOC_TYPES, 'نوع المستند غير معروف')).max(10).optional()
);

const applySchema = withPasswordPolicy(z
  .object({
    name: z.string().trim().min(2, 'اسم المسؤول مطلوب').max(80, 'الاسم طويل جداً'),
    phone,
    email,
    password,
    business_name: z.string().trim().min(2, 'اسم النشاط مطلوب').max(120, 'اسم النشاط طويل جداً'),

    category_id: z.preprocess(numberLike, z.number().int().positive().optional()),
    category: z.string().trim().max(60, 'اسم الفئة طويل جداً').optional(),
    description: z.string().trim().max(2000, 'الوصف طويل جداً').optional(),
    city: z.string().trim().max(80).optional(),
    address: z.string().trim().max(200).optional(),
    service_areas: z.preprocess(
      arrayLike,
      z.array(z.string().trim().min(1)).max(20, 'الحد الأقصى 20 منطقة').default([])
    ),
    latitude: z.preprocess(numberLike, z.number().min(-90, 'خط العرض غير صحيح').max(90, 'خط العرض غير صحيح').nullable().optional()),
    longitude: z.preprocess(numberLike, z.number().min(-180, 'خط الطول غير صحيح').max(180, 'خط الطول غير صحيح').nullable().optional()),

    working_hours: z.preprocess(jsonLike, z.array(workingHour).max(30, 'عدد المواعيد كبير').default([])),
    document_types: documentTypes,
  })
  .refine((data) => data.category_id !== undefined || (data.category || '').trim().length >= 2, {
    message: 'اختار القسم الرئيسي',
    path: ['category_id'],
  }));

const updateProfileSchema = z
  .object({
    business_name: z.string().trim().min(2, 'اسم النشاط مطلوب').max(120).optional(),
    category_id: z.preprocess(numberLike, z.number().int().positive().optional()),
    category: z.string().trim().min(2, 'فئة الخدمة مطلوبة').max(60).optional(),
    description: z.string().trim().max(2000).optional(),
    city: z.string().trim().max(80).optional(),
    address: z.string().trim().max(200).optional(),
    service_areas: z.preprocess(arrayLike, z.array(z.string().trim().min(1)).max(20).optional()),
    latitude: z.preprocess(numberLike, z.number().min(-90, 'خط العرض غير صحيح').max(90, 'خط العرض غير صحيح').nullable().optional()),
    longitude: z.preprocess(numberLike, z.number().min(-180, 'خط الطول غير صحيح').max(180, 'خط الطول غير صحيح').nullable().optional()),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'مفيش بيانات للتحديث',
  });

const serviceSchema = z.object({
  name: z.string().trim().min(2, 'اسم الخدمة طويل جداً').max(120, 'اسم الخدمة طويل جداً').optional(),
  description: z.string().trim().max(1000).optional(),
  price: z.preprocess(numberLike, z.number().min(0, 'السعر لازم يكون صفر أو أكثر')),
  duration_minutes: z.preprocess(
    numberLike,
    z.number().int().min(5, 'المدة 5 دقائق على الأقل').max(600, 'المدة 10 ساعات كحد أقصى').default(30)
  ),
  is_active: z.preprocess(booleanLike, z.boolean().default(true)),
  subcategory_id: z.preprocess(numberLike, z.number().int().positive().optional()),
});

const updateServiceSchema = serviceSchema.partial().refine(
  (data) => Object.values(data).some((value) => value !== undefined),
  { message: 'مفيش بيانات للتحديث' }
);

const hoursSchema = z.preprocess(
  (value) => (Array.isArray(value) ? { hours: value } : value),
  z.object({
    hours: z.array(workingHour).max(30, 'عدد المواعيد كبير'),
  })
);

const requestsQuerySchema = z.object({
  status: z.enum(['pending', 'accepted', 'rejected', 'completed', 'cancelled']).optional(),
  page: z.preprocess(numberLike, z.number().int().min(1).default(1)),
  limit: z.preprocess(numberLike, z.number().int().min(1).max(50).default(20)),
});

const rejectSchema = z.object({
  reason: z.string().trim().min(3, 'سبب الرفض مطلوب').max(500, 'السبب طويل جداً'),
});

const documentsSchema = z.object({
  document_types: documentTypes,
});

module.exports = {
  DOC_TYPES,
  applySchema,
  updateProfileSchema,
  serviceSchema,
  updateServiceSchema,
  hoursSchema,
  requestsQuerySchema,
  rejectSchema,
  documentsSchema,
};
