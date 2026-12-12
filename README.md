# AFshow — الباك إند

باك إند كامل لتطبيق AFshow (حجز خدمات: حلاقة، صالونات، خياطة…)، مبني بـ **Node.js + Express + PostgreSQL + JWT**، من غير أي ORM — SQL عادي وملفات migrations واضحة.

- العميل يسجل ويحجز.
- صاحب الخدمة (محل/صالون) يسجل بياناته ويرفع صور ومستنداته، وحسابه يفضل **بانتظار الموافقة** لحد ما الأدمن يقبله.
- الأدمن يراجع الطلبات ويقبل أو يرفض بسبب.
- بعد الموافقة مقدم الخدمة بيظهر في القوائم العامة، وبيشوف الطلبات اللي جتله ويقبلها أو يرفضها.

---

## 1) التشغيل بـ Docker (الأسهل)

محتاج Docker + Docker Compose بس.

```bash
cp .env.example .env
# افتح .env وغيّر JWT_SECRET لقيمة طويلة عشوائية
docker compose up -d --build
```

- الـ API: `http://localhost:4000`
- قاعدة البيانات: `localhost:5432` (المستخدم/الباسورد من `.env`)
- أول تشغيل بيعمل migrations + seed أوتوماتيك (الفئات + حساب الأدمن).

متابعة اللوج:

```bash
docker compose logs -f api
```

إيقاف:

```bash
docker compose down          # بيسيب الداتا
docker compose down -v       # بيمسح الداتا والصور كمان
```

الصور المرفوعة محفوظة في volume اسمه `uploads`، والداتا في `db_data`.

---

## 2) التشغيل بدون Docker

محتاج Node.js 18+ و PostgreSQL 14+.

```bash
# 1) اعمل قاعدة بيانات
createdb afshow

# 2) الإعدادات
cp .env.example .env
# عدّل PGHOST / PGPORT / PGUSER / PGPASSWORD / PGDATABASE
# وحدد JWT_SECRET

# 3) المكتبات
npm install

# 4) الجداول + البيانات الأولية
npm run migrate
npm run seed

# 5) التشغيل
npm start          # أو npm run dev للتطوير مع إعادة تشغيل تلقائي
```

الـ API هيشتغل على `http://localhost:4000`.

---

## 3) حساب الأدمن

`npm run seed` (أو أول تشغيل على Docker) بيعمل حساب أدمن من المتغيرات دي:

| المتغير | القيمة الافتراضية |
| --- | --- |
| `ADMIN_PHONE` | `01000000000` |
| `ADMIN_PASSWORD` | `Admin@12345` |
| `ADMIN_NAME` | `مدير التطبيق` |

> **مهم:** غيّر الباسورد قبل النشر. تقدر تغيّره من `POST /api/auth/change-password` بعد تسجيل الدخول.

الأدمن بيدخل من نفس مسار الدخول العادي `POST /api/auth/login` برقمه وباسورده، والتوكن بيبقى دوره `admin`.

---

## 4) شكل الردود

**نجاح (عنصر واحد):**

```json
{ "data": { "...": "..." } }
```

**نجاح (قائمة):**

```json
{ "data": [ ... ], "meta": { "page": 1, "limit": 20, "total": 42, "total_pages": 3 } }
```

**خطأ (دائماً بنفس الشكل):**

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "بيانات غير صحيحة",
    "details": [{ "field": "phone", "message": "رقم الهاتف مطلوب" }]
  }
}
```

- `message` نص عربي جاهز للعرض في التطبيق.
- `code` ثابت بالإنجليزي تستخدمه في الكود (switch عليه).
- أكواد الأخطاء الشائعة: `VALIDATION_ERROR`, `UNAUTHORIZED`, `INVALID_TOKEN`, `FORBIDDEN`, `WRONG_ROLE`, `NOT_FOUND`, `PHONE_TAKEN`, `EMAIL_TAKEN`, `SLOT_TAKEN`, `OUTSIDE_WORKING_HOURS`, `DATE_IN_PAST`, `INVALID_STATUS`, `ALREADY_REVIEWED`, `UNSUPPORTED_FILE`, `FILE_TOO_LARGE`, `TOO_MANY_ATTEMPTS`.

**المصادقة:** بعد الدخول بيجي `token`، وتبعته في كل طلب محمي:

```
Authorization: Bearer <token>
```

كل الأسماء في الـ JSON بـ snake_case زي الداتابيز.

---

## 5) المسارات (Endpoints)

### المصادقة `/api/auth`

| Method | Path | مين | الوظيفة |
| --- | --- | --- | --- |
| POST | `/register` | عام | تسجيل عميل جديد (name, phone, password, email?) |
| POST | `/login` | عام | دخول برقم الهاتف + الباسورد → JWT |
| GET | `/me` | أي مستخدم | بيانات الحساب (+ حالة مقدم الخدمة لو هو) |
| PATCH | `/me` | أي مستخدم | تعديل الاسم/الإيميل |
| POST | `/change-password` | أي مستخدم | تغيير الباسورد |

### مقدم الخدمة `/api/provider`

| Method | Path | الوظيفة |
| --- | --- | --- |
| POST | `/apply` | **عام** — تسجيل مقدم خدمة جديد (multipart مع الملفات) |
| GET | `/status` | حالة الطلب: pending / approved / rejected + سبب الرفض |
| GET | `/me` | الملف كامل: بيانات + مستندات + خدمات + مواعيد |
| PATCH | `/me` | تعديل بيانات النشاط (الاسم، الفئة، الوصف، المناطق…) |
| GET/POST | `/services` | عرض/إضافة خدمة |
| PATCH/DELETE | `/services/:id` | تعديل/حذف خدمة |
| GET | `/hours` | مواعيد العمل |
| PUT | `/hours` | استبدال المواعيد كلها |
| GET | `/requests` | الطلبات الجاية له (`?status=pending`) |
| POST | `/requests/:id/accept` | قبول طلب |
| POST | `/requests/:id/reject` | رفض طلب (`{ "reason": "..." }`) |
| POST | `/requests/:id/complete` | تأكيد إتمام الطلب |
| GET | `/dashboard` | ملخص: عدادات + أقرب الطلبات + التقييم |
| POST | `/documents` | رفع مستندات إضافية (multipart) |
| DELETE | `/documents/:id` | حذف مستند |

### عام `/api/public` (بدون تسجيل دخول)

| Method | Path | الوظيفة |
| --- | --- | --- |
| GET | `/categories` | الفئات مع عدد مقدمي الخدمة في كل فئة |
| GET | `/providers` | قائمة المعتمدين: `?q=&category=&city=&sort=rating\|price_asc\|price_desc\|newest&page=&limit=` |
| GET | `/providers/:id` | تفاصيل مقدم خدمة + خدماته + مواعيده + آخر التقييمات |
| GET | `/providers/:id/reviews` | تقييمات مقدم الخدمة (صفحات) |
| GET | `/providers/:id/availability?date=YYYY-MM-DD&service_id=` | المواعيد الفاضية في يوم معين |

### الحجز `/api/bookings` (عميل)

| Method | Path | الوظيفة |
| --- | --- | --- |
| POST | `/` | إنشاء حجز (provider_id, service_id, scheduled_at, customer_name?, customer_phone?, notes?) |
| GET | `/` | حجوزاتي (`?status=`) |
| GET | `/:id` | حجز واحد (للعميل صاحبه أو مقدم الخدمة أو الأدمن) |
| POST | `/:id/cancel` | إلغاء حجز |
| POST | `/:id/review` | تقييم بعد الإتمام (`{ rating: 1-5, comment? }`) |

### المفضلة `/api/favorites` (عميل)

| Method | Path | الوظيفة |
| --- | --- | --- |
| GET | `/` | قائمة المفضلة |
| POST | `/:providerId` | إضافة |
| DELETE | `/:providerId` | إزالة |

### الأدمن `/api/admin`

| Method | Path | الوظيفة |
| --- | --- | --- |
| GET | `/providers` | طلبات مقدمي الخدمة (`?status=pending\|approved\|rejected&q=`) |
| GET | `/providers/:id` | الطلب كامل بالمستندات |
| POST | `/providers/:id/approve` | موافقة |
| POST | `/providers/:id/reject` | رفض بسبب (`{ "reason": "..." }`) |
| GET | `/bookings` | كل الحجوزات (`?status=&provider_id=&customer_id=`) |
| GET | `/stats` | إحصائيات سريعة |
| PATCH | `/users/:id/status` | إيقاف/تفعيل حساب (`{ "is_active": false }`) |

### أخرى

| Method | Path | الوظيفة |
| --- | --- | --- |
| GET | `/api/health` | فحص إن السيرفر شغال |
| GET | `/uploads/<file>` | الصور والمستندات المرفوعة |

---

## 6) دورة حياة مقدم الخدمة والحجز

**مقدم الخدمة:**

```
POST /provider/apply  →  pending
        ↓ (الأدمن)
   approved  →  يظهر في /public/providers ويستقبل حجوزات
   rejected  →  يظهر له سبب الرفض في /provider/status
```

- الفئة **مفتوحة**: أي نص يكتبه مقدم الخدمة بيتسجل، ولو الفئة جديدة بتتضاف لجدول `categories` تلقائياً (مقارنة غير حساسة لحالة الحروف).
- مواعيد العمل هو اللي بيحددها لكل يوم (`weekday`: 0 = الأحد … 6 = السبت)، ويقدر يحط أكتر من فترة في نفس اليوم (مثلاً 9–14 و17–22) بشرط مفيش تداخل.
- الحجز بيتأكد إنه جوه مواعيد العمل بتوقيت `APP_TIMEZONE` (افتراضي `Africa/Cairo`).

**الحجز:**

```
pending → accepted → completed → (تقييم)
   ↓         ↓
rejected   cancelled
```

- ممنوع حجزين في نفس الميعاد لنفس مقدم الخدمة وهو لسه قائم (index فريد على `pending`/`accepted`).
- لو الحجز اتلغى أو اترفض، الميعاد بيرجع متاح تاني.
- التقييم مرة واحدة لكل حجز، وبعد `completed` بس، وبيحدّث متوسط تقييم مقدم الخدمة فوراً.

---

## 7) رفع الملفات

- `multipart/form-data`، اسم الحقل `documents` (حتى 10 ملفات في المرة، 5 ميجا للملف — يتظبط من `UPLOAD_MAX_FILES` و `UPLOAD_MAX_MB`).
- المسموح: `jpg, png, webp, heic, pdf`.
- الملفات بتتحفظ في `UPLOAD_DIR` باسم مولّد على السيرفر (مفيش خطر من اسم الملف الأصلي)، والمسار النسبي بيتخزن في الداتابيز وبيترجع في `file_url`.
- نوع المستند (اختياري) بيتبعت في `document_types` بفاصلة أو JSON array: `id_card, commercial_register, license, shop_photo, portfolio, other`.

---

## 8) هيكل المشروع

```
migrations/001_init.sql      الجداول والفهارس والقيود
scripts/migrate.js           يشغل ملفات الـ migrations بالترتيب
scripts/seed.js              الفئات + حساب الأدمن
src/server.js                نقطة التشغيل (listen + إغلاق آمن)
src/app.js                   إعداد Express والمسارات
src/config.js                قراءة متغيرات البيئة
src/db.js                    Pool + withTransaction
src/errors.js                أخطاء الـ API الموحدة
src/middleware/              auth / validate / upload / error / rateLimit / logger
src/validators/              schemas التحقق (zod)
src/controllers/             منطق كل جزء
src/routes/                  تعريف المسارات
src/utils/                   JWT، الهاتف، الوقت، التنسيق
```

---

## 9) أمثلة سريعة

تسجيل عميل:

```bash
curl -X POST http://localhost:4000/api/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"name":"محمود","phone":"01234567890","password":"secret123"}'
```

تسجيل مقدم خدمة مع صورة:

```bash
curl -X POST http://localhost:4000/api/provider/apply \
  -F 'name=أحمد سيد' -F 'phone=01122334455' -F 'password=secret123' \
  -F 'business_name=صالون النخبة' -F 'category=صالون نسائي' -F 'city=الجيزة' \
  -F 'service_areas=["الدقي","المهندسين"]' \
  -F 'working_hours=[{"weekday":1,"start_time":"09:00","end_time":"18:00"}]' \
  -F 'documents=@shop.jpg' -F 'document_types=shop_photo'
```

حجز:

```bash
curl -X POST http://localhost:4000/api/bookings \
  -H "Authorization: Bearer $CUSTOMER_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"provider_id":1,"service_id":1,"scheduled_at":"2026-12-15T10:00:00+02:00"}'
```

---

## 10) ملاحظات

- **التوقيت:** كل المواعيد بتتخزن `timestamptz`، والحسابات (يوم الأسبوع، ساعات العمل، مواعيد اليوم) بتتم بتوقيت `APP_TIMEZONE`.
- **كلمات المرور:** bcrypt (10 rounds)، ومفيش أي مسار بيرجع الـ hash.
- **حد المحاولات:** 20 محاولة دخول كل 15 دقيقة لكل IP+رقم. الحد في الذاكرة، فلو هتشغل أكتر من نسخة استخدم Redis أو حد على الـ proxy.
- **الأمان:** كل مسار محمي بيتأكد من التوكن ومن إن الحساب لسه موجود ومفعّل، والصلاحيات على مستوى الدور (`customer` / `provider` / `admin`) وعلى مستوى ملكية العنصر (مقدم الخدمة يشوف طلباته بس).
- **قبل النشر:** غيّر `JWT_SECRET` و `ADMIN_PASSWORD`، وحدد `PUBLIC_BASE_URL` لو هتستخدم روابط كاملة للصور، وشغّل HTTPS (nginx أو أي reverse proxy).
- **التراجع عن migration:** مفيش rollback تلقائي (مقصود، عشان البساطة). خد نسخة احتياطية قبل أي تعديل على السكيمة.
