-- =========================================================
-- 002: الأقسام الفرعية + ربط الخدمة بالقسم الفرعي
-- =========================================================

CREATE TABLE subcategories (
    id          BIGSERIAL PRIMARY KEY,
    category_id BIGINT      NOT NULL REFERENCES categories (id) ON DELETE CASCADE,
    name        TEXT        NOT NULL CHECK (length(btrim(name)) > 0),
    -- القسم الشامل بيجيب كل مقدمي الخدمة في القسم الكبير
    is_general  BOOLEAN     NOT NULL DEFAULT FALSE,
    sort_order  INT         NOT NULL DEFAULT 0,
    is_active   BOOLEAN     NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (category_id, name)
);

CREATE INDEX subcategories_category_idx ON subcategories (category_id, sort_order);

ALTER TABLE services
    ADD COLUMN subcategory_id BIGINT REFERENCES subcategories (id) ON DELETE SET NULL;

CREATE INDEX services_subcategory_idx ON services (subcategory_id);

-- =========================================================
-- بيانات مبدئية: «خدمة شاملة» + الأقسام الفرعية لكل كاتيجوري
-- =========================================================

INSERT INTO subcategories (category_id, name, sort_order, is_general)
SELECT c.id, v.name, v.ord, v.is_general
  FROM categories c
  JOIN (VALUES
    ('خدمة شاملة',        0, TRUE),
    ('حلاوه وشمع جسم',    1, FALSE),
    ('الاكسسوارات',       2, FALSE),
    ('مستحضرات التجميل',  3, FALSE),
    ('تنضيف بشره',        4, FALSE),
    ('البادكير ومناكير',  5, FALSE),
    ('ميك اب وتسريحات',   6, FALSE),
    ('عربية الملكه',      7, FALSE),
    ('ماكروبليدنج حواجب', 8, FALSE),
    ('تصفيف الشعر',       9, FALSE),
    ('تصاميم الملابس',   10, FALSE),
    ('المساج واسبا',     11, FALSE),
    ('تنسيق كوش عروسه',  12, FALSE)
  ) AS v(name, ord, is_general) ON TRUE
 WHERE c.name = 'صالونات نسائية'
ON CONFLICT (category_id, name) DO NOTHING;

INSERT INTO subcategories (category_id, name, sort_order, is_general)
SELECT c.id, v.name, v.ord, v.is_general
  FROM categories c
  JOIN (VALUES
    ('خدمة شاملة',   0, TRUE),
    ('حلاقة شعر',    1, FALSE),
    ('حلاقة لحية',   2, FALSE),
    ('تنظيف بشره',   3, FALSE),
    ('صبغة شعر',     4, FALSE),
    ('عناية بالشعر', 5, FALSE),
    ('مساج',         6, FALSE),
    ('عطور',         7, FALSE)
  ) AS v(name, ord, is_general) ON TRUE
 WHERE c.name = 'حلاقة رجال'
ON CONFLICT (category_id, name) DO NOTHING;

INSERT INTO subcategories (category_id, name, sort_order, is_general)
SELECT c.id, v.name, v.ord, v.is_general
  FROM categories c
  JOIN (VALUES
    ('خدمة شاملة',    0, TRUE),
    ('تفصيل فساتين',  1, FALSE),
    ('تعديل ملابس',   2, FALSE),
    ('فساتين زفاف',   3, FALSE),
    ('أزياء محجبات',  4, FALSE),
    ('تطريز',         5, FALSE)
  ) AS v(name, ord, is_general) ON TRUE
 WHERE c.name = 'خياطين نساء'
ON CONFLICT (category_id, name) DO NOTHING;

INSERT INTO subcategories (category_id, name, sort_order, is_general)
SELECT c.id, v.name, v.ord, v.is_general
  FROM categories c
  JOIN (VALUES
    ('خدمة شاملة',   0, TRUE),
    ('بدلات رسمية',  1, FALSE),
    ('قمصان',        2, FALSE),
    ('تعديل ملابس',  3, FALSE),
    ('زي موحد',      4, FALSE),
    ('عبايات',       5, FALSE)
  ) AS v(name, ord, is_general) ON TRUE
 WHERE c.name = 'خياطين رجال'
ON CONFLICT (category_id, name) DO NOTHING;
