
DROP TABLE IF EXISTS _cat_map;
DROP TABLE IF EXISTS _cat_dupes;

INSERT INTO categories (name)
SELECT 'خياطين رجال'
WHERE NOT EXISTS (
  SELECT 1 FROM categories WHERE lower(btrim(name)) = lower('خياطين رجال')
);

CREATE TABLE _cat_map (canonical_id int, canonical_name text);

INSERT INTO _cat_map (canonical_id, canonical_name)
SELECT c.id, v.canonical_name
  FROM (VALUES
          (1, 'حلاقة رجال'),
          (2, 'صالونات نسائية'),
          (3, 'خياطين نساء')
       ) AS v(cid, canonical_name)
  JOIN categories c ON c.id = v.cid;

INSERT INTO _cat_map (canonical_id, canonical_name)
SELECT id, 'خياطين رجال'
  FROM categories
 WHERE lower(btrim(name)) = lower('خياطين رجال')
 ORDER BY id
 LIMIT 1;

CREATE TABLE _cat_dupes AS
SELECT
  c.id AS dup_id,
  COALESCE(
    (SELECT m.canonical_id
       FROM _cat_map m
      WHERE lower(btrim(c.name)) = lower(m.canonical_name)
      ORDER BY m.canonical_id
      LIMIT 1),
    (SELECT m.canonical_id
       FROM _cat_map m
      WHERE m.canonical_name = CASE
              WHEN c.name ILIKE '%صالون%' THEN 'صالونات نسائية'
              WHEN c.name ILIKE '%حلاق%' THEN 'حلاقة رجال'
              WHEN c.name ILIKE '%خياط%'
                   AND (c.name ILIKE '%نساء%' OR c.name ILIKE '%نسائي%' OR c.name ILIKE '%تعديل%')
                THEN 'خياطين نساء'
              WHEN c.name ILIKE '%خياط%' THEN 'خياطين رجال'
              ELSE NULL
            END
      LIMIT 1)
  ) AS canonical_id
FROM categories c
WHERE c.id NOT IN (SELECT canonical_id FROM _cat_map);

UPDATE providers p
   SET category_id = d.canonical_id,
       updated_at = now()
  FROM _cat_dupes d
 WHERE p.category_id = d.dup_id
   AND d.canonical_id IS NOT NULL;

UPDATE services sv
   SET subcategory_id = NULL
 WHERE sv.subcategory_id IN (
   SELECT s.id
     FROM subcategories s
     JOIN _cat_dupes d ON d.dup_id = s.category_id
    WHERE d.canonical_id IS NOT NULL
 );

DELETE FROM subcategories
 WHERE category_id IN (SELECT dup_id FROM _cat_dupes WHERE canonical_id IS NOT NULL);

DELETE FROM categories
 WHERE id IN (SELECT dup_id FROM _cat_dupes WHERE canonical_id IS NOT NULL);

UPDATE categories c
   SET name = m.canonical_name
  FROM _cat_map m
 WHERE c.id = m.canonical_id
   AND c.name <> m.canonical_name;

INSERT INTO subcategories (category_id, name, is_general, sort_order, is_active)
SELECT m.canonical_id, v.name, false, v.sort_order, true
  FROM _cat_map m
 CROSS JOIN (VALUES
              ('بدلات رسمية', 1),
              ('قمصان', 2),
              ('تعديل ملابس', 3),
              ('زي موحد', 4),
              ('عبايات', 5)
            ) AS v(name, sort_order)
 WHERE m.canonical_name = 'خياطين رجال'
   AND NOT EXISTS (
     SELECT 1
       FROM subcategories s
      WHERE s.category_id = m.canonical_id
        AND lower(btrim(s.name)) = lower(v.name)
   );

INSERT INTO subcategories (category_id, name, is_general, sort_order, is_active)
SELECT m.canonical_id, 'خدمة شاملة', true, 0, true
  FROM _cat_map m
 WHERE NOT EXISTS (
   SELECT 1 FROM subcategories s
    WHERE s.category_id = m.canonical_id
      AND s.is_general
 );

UPDATE subcategories
   SET is_active = true
 WHERE is_general
   AND category_id IN (SELECT canonical_id FROM _cat_map);

DROP TABLE IF EXISTS _cat_dupes;
DROP TABLE IF EXISTS _cat_map;

SELECT c.id,
       c.name,
       (SELECT count(*) FROM subcategories s WHERE s.category_id = c.id) AS subcategories,
       (SELECT count(*) FROM providers p WHERE p.category_id = c.id) AS providers
  FROM categories c
 ORDER BY c.id;
