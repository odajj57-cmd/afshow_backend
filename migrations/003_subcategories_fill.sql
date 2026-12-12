-- =========================================================
-- 003: ضمان إن كل قسم عنده «خدمة شاملة» + أقسام فرعية للأقسام اللي لسه فاضية
-- (مافيش دمج أو تعديل لأي قسم موجود — بس إضافة)
-- =========================================================

INSERT INTO subcategories (category_id, name, sort_order, is_general)
SELECT c.id, 'خدمة شاملة', 0, TRUE
  FROM categories c
 WHERE NOT EXISTS (
        SELECT 1 FROM subcategories s
         WHERE s.category_id = c.id AND s.is_general
       )
ON CONFLICT (category_id, name) DO NOTHING;

-- صالون نسائي
INSERT INTO subcategories (category_id, name, sort_order, is_general)
SELECT c.id, v.name, v.ord, FALSE
  FROM categories c
  JOIN (VALUES
    ('حلاوه وشمع جسم', 1), ('الاكسسوارات', 2), ('مستحضرات التجميل', 3),
    ('تنضيف بشره', 4), ('البادكير ومناكير', 5), ('ميك اب وتسريحات', 6),
    ('عربية الملكه', 7), ('ماكروبليدنج حواجب', 8), ('تصفيف الشعر', 9),
    ('تصاميم الملابس', 10), ('المساج واسبا', 11), ('تنسيق كوش عروسه', 12)
  ) AS v(name, ord) ON TRUE
 WHERE c.name = 'صالون نسائي'
ON CONFLICT (category_id, name) DO NOTHING;

-- حلاقة رجالي
INSERT INTO subcategories (category_id, name, sort_order, is_general)
SELECT c.id, v.name, v.ord, FALSE
  FROM categories c
  JOIN (VALUES
    ('حلاقة شعر', 1), ('حلاقة لحية', 2), ('تنظيف بشره', 3),
    ('صبغة شعر', 4), ('عناية بالشعر', 5), ('مساج', 6), ('عطور', 7)
  ) AS v(name, ord) ON TRUE
 WHERE c.name = 'حلاقة رجالي'
ON CONFLICT (category_id, name) DO NOTHING;

-- خياطة وتعديلات
INSERT INTO subcategories (category_id, name, sort_order, is_general)
SELECT c.id, v.name, v.ord, FALSE
  FROM categories c
  JOIN (VALUES
    ('تفصيل فساتين', 1), ('تعديل ملابس', 2), ('فساتين زفاف', 3),
    ('أزياء محجبات', 4), ('تطريز', 5)
  ) AS v(name, ord) ON TRUE
 WHERE c.name = 'خياطة وتعديلات'
ON CONFLICT (category_id, name) DO NOTHING;

-- سبا ومساج
INSERT INTO subcategories (category_id, name, sort_order, is_general)
SELECT c.id, v.name, v.ord, FALSE
  FROM categories c
  JOIN (VALUES
    ('مساج', 1), ('سبا', 2), ('عناية بالجسم', 3), ('حمام مغربي', 4)
  ) AS v(name, ord) ON TRUE
 WHERE c.name = 'سبا ومساج'
ON CONFLICT (category_id, name) DO NOTHING;

-- عناية بالبشرة
INSERT INTO subcategories (category_id, name, sort_order, is_general)
SELECT c.id, v.name, v.ord, FALSE
  FROM categories c
  JOIN (VALUES
    ('تنظيف بشره', 1), ('فيشل', 2), ('تقشير', 3), ('علاج حبوب', 4)
  ) AS v(name, ord) ON TRUE
 WHERE c.name = 'عناية بالبشرة'
ON CONFLICT (category_id, name) DO NOTHING;

-- مكياج
INSERT INTO subcategories (category_id, name, sort_order, is_general)
SELECT c.id, v.name, v.ord, FALSE
  FROM categories c
  JOIN (VALUES
    ('مكياج عروس', 1), ('مكياج سواريه', 2), ('مكياج ناعم', 3), ('رموش', 4)
  ) AS v(name, ord) ON TRUE
 WHERE c.name = 'مكياج'
ON CONFLICT (category_id, name) DO NOTHING;
