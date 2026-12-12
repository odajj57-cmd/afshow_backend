-- AFshow - initial schema
-- Postgres 14+. No extensions required.

-- =========================================================
-- users: كل الحسابات (عميل / مقدم خدمة / أدمن)
-- =========================================================
CREATE TABLE users (
    id            BIGSERIAL PRIMARY KEY,
    role          TEXT        NOT NULL CHECK (role IN ('customer', 'provider', 'admin')),
    name          TEXT        NOT NULL CHECK (length(btrim(name)) > 0),
    phone         TEXT        NOT NULL UNIQUE,
    email         TEXT,
    password_hash TEXT        NOT NULL,
    is_active     BOOLEAN     NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX users_email_unique_idx ON users (lower(email)) WHERE email IS NOT NULL;
CREATE INDEX users_role_idx ON users (role);

-- =========================================================
-- categories: فئات الخدمة (مفتوحة - تزيد تلقائياً من تسجيل مقدمي الخدمة)
-- =========================================================
CREATE TABLE categories (
    id         BIGSERIAL PRIMARY KEY,
    name       TEXT        NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX categories_name_unique_idx ON categories (lower(name));

-- =========================================================
-- providers: ملف مقدم الخدمة
-- =========================================================
CREATE TABLE providers (
    id               BIGSERIAL PRIMARY KEY,
    user_id          BIGINT      NOT NULL UNIQUE REFERENCES users (id) ON DELETE CASCADE,
    business_name    TEXT        NOT NULL CHECK (length(btrim(business_name)) > 0),
    category_id      BIGINT      REFERENCES categories (id) ON DELETE SET NULL,
    description      TEXT,
    city             TEXT,
    address          TEXT,
    service_areas    TEXT[]      NOT NULL DEFAULT '{}',
    status           TEXT        NOT NULL DEFAULT 'pending'
                                 CHECK (status IN ('pending', 'approved', 'rejected')),
    rejection_reason TEXT,
    reviewed_by      BIGINT      REFERENCES users (id) ON DELETE SET NULL,
    reviewed_at      TIMESTAMPTZ,
    rating_avg       NUMERIC(3, 2) NOT NULL DEFAULT 0 CHECK (rating_avg >= 0 AND rating_avg <= 5),
    rating_count     INTEGER     NOT NULL DEFAULT 0 CHECK (rating_count >= 0),
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX providers_status_idx ON providers (status);
CREATE INDEX providers_category_idx ON providers (category_id);
CREATE INDEX providers_rating_idx ON providers (rating_avg DESC, rating_count DESC);

-- =========================================================
-- provider_documents: صور ومستندات مقدم الخدمة
-- =========================================================
CREATE TABLE provider_documents (
    id            BIGSERIAL PRIMARY KEY,
    provider_id   BIGINT      NOT NULL REFERENCES providers (id) ON DELETE CASCADE,
    doc_type      TEXT        NOT NULL DEFAULT 'other'
                              CHECK (doc_type IN ('id_card', 'commercial_register', 'license',
                                                  'shop_photo', 'portfolio', 'other')),
    file_path     TEXT        NOT NULL,
    original_name TEXT,
    mime_type     TEXT,
    size_bytes    BIGINT      CHECK (size_bytes IS NULL OR size_bytes >= 0),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX provider_documents_provider_idx ON provider_documents (provider_id);

-- =========================================================
-- services: الخدمات اللي مقدم الخدمة بيقدمها
-- =========================================================
CREATE TABLE services (
    id               BIGSERIAL PRIMARY KEY,
    provider_id      BIGINT        NOT NULL REFERENCES providers (id) ON DELETE CASCADE,
    name             TEXT          NOT NULL CHECK (length(btrim(name)) > 0),
    description      TEXT,
    price            NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
    duration_minutes INTEGER       NOT NULL DEFAULT 30 CHECK (duration_minutes BETWEEN 5 AND 600),
    image_path       TEXT,
    is_active        BOOLEAN       NOT NULL DEFAULT TRUE,
    created_at       TIMESTAMPTZ   NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ   NOT NULL DEFAULT now()
);

CREATE INDEX services_provider_idx ON services (provider_id);
CREATE INDEX services_provider_price_idx ON services (provider_id, price);

-- =========================================================
-- working_hours: مواعيد العمل (مقدم الخدمة هو اللي بيحددها)
-- weekday: 0 = الأحد ... 6 = السبت
-- =========================================================
CREATE TABLE working_hours (
    id          BIGSERIAL PRIMARY KEY,
    provider_id BIGINT      NOT NULL REFERENCES providers (id) ON DELETE CASCADE,
    weekday     SMALLINT    NOT NULL CHECK (weekday BETWEEN 0 AND 6),
    start_time  TIME        NOT NULL,
    end_time    TIME        NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT working_hours_range_check CHECK (end_time > start_time),
    CONSTRAINT working_hours_unique_slot UNIQUE (provider_id, weekday, start_time)
);

CREATE INDEX working_hours_provider_idx ON working_hours (provider_id);

-- =========================================================
-- bookings: طلبات الحجز
-- =========================================================
CREATE TABLE bookings (
    id               BIGSERIAL PRIMARY KEY,
    customer_id      BIGINT        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    provider_id      BIGINT        NOT NULL REFERENCES providers (id) ON DELETE CASCADE,
    service_id       BIGINT        REFERENCES services (id) ON DELETE SET NULL,
    service_name     TEXT          NOT NULL,
    price            NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (price >= 0),
    duration_minutes INTEGER       NOT NULL DEFAULT 30 CHECK (duration_minutes > 0),
    scheduled_at     TIMESTAMPTZ   NOT NULL,
    customer_name    TEXT          NOT NULL,
    customer_phone   TEXT          NOT NULL,
    notes            TEXT,
    status           TEXT          NOT NULL DEFAULT 'pending'
                                   CHECK (status IN ('pending', 'accepted', 'rejected',
                                                     'completed', 'cancelled')),
    provider_note    TEXT,
    responded_at     TIMESTAMPTZ,
    created_at       TIMESTAMPTZ   NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ   NOT NULL DEFAULT now()
);

CREATE INDEX bookings_customer_idx ON bookings (customer_id, created_at DESC);
CREATE INDEX bookings_provider_idx ON bookings (provider_id, created_at DESC);
CREATE INDEX bookings_scheduled_idx ON bookings (scheduled_at);
CREATE INDEX bookings_status_idx ON bookings (status);

-- نفس الميعاد لمقدم الخدمة نفسه ميتحجزش مرتين وهو لسه قائم
CREATE UNIQUE INDEX bookings_active_slot_unique_idx
    ON bookings (provider_id, scheduled_at)
    WHERE status IN ('pending', 'accepted');

-- =========================================================
-- reviews: تقييم بعد إتمام الحجز (تقييم واحد لكل حجز)
-- =========================================================
CREATE TABLE reviews (
    id          BIGSERIAL PRIMARY KEY,
    booking_id  BIGINT      NOT NULL UNIQUE REFERENCES bookings (id) ON DELETE CASCADE,
    provider_id BIGINT      NOT NULL REFERENCES providers (id) ON DELETE CASCADE,
    customer_id BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    rating      SMALLINT    NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment     TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX reviews_provider_idx ON reviews (provider_id, created_at DESC);
CREATE INDEX reviews_customer_idx ON reviews (customer_id);

-- =========================================================
-- favorites: المفضلة عند العميل
-- =========================================================
CREATE TABLE favorites (
    customer_id BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    provider_id BIGINT      NOT NULL REFERENCES providers (id) ON DELETE CASCADE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (customer_id, provider_id)
);

CREATE INDEX favorites_provider_idx ON favorites (provider_id);
