ALTER TABLE provider_documents DROP CONSTRAINT IF EXISTS provider_documents_doc_type_check;

ALTER TABLE provider_documents
  ADD CONSTRAINT provider_documents_doc_type_check
  CHECK (doc_type IN ('id_card', 'commercial_register', 'license', 'shop_photo', 'portfolio', 'profile_photo', 'other'));

DELETE FROM categories c
 WHERE lower(btrim(c.name)) NOT IN ('حلاقة رجال', 'صالونات نسائية', 'خياطين نساء', 'خياطين رجال')
   AND NOT EXISTS (SELECT 1 FROM providers p WHERE p.category_id = c.id);
