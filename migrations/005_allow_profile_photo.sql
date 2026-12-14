DO $$
DECLARE
  allowed text[] := ARRAY[
    'id_card',
    'commercial_register',
    'license',
    'shop_photo',
    'portfolio',
    'profile_photo',
    'other'
  ];
  dropped int := 0;
  fixed int := 0;
  con record;
BEGIN
  IF to_regclass('public.provider_documents') IS NULL THEN
    RAISE NOTICE 'provider_documents not found, skipping 005';
    RETURN;
  END IF;

  FOR con IN
    SELECT c.conname
      FROM pg_constraint c
     WHERE c.conrelid = 'public.provider_documents'::regclass
       AND c.contype = 'c'
       AND pg_get_constraintdef(c.oid) ILIKE '%doc_type%'
  LOOP
    EXECUTE format('ALTER TABLE public.provider_documents DROP CONSTRAINT %I', con.conname);
    dropped := dropped + 1;
  END LOOP;

  RAISE NOTICE 'dropped % doc_type constraint(s)', dropped;

  UPDATE public.provider_documents
     SET doc_type = 'other'
   WHERE doc_type IS NULL
      OR btrim(doc_type) = ''
      OR lower(btrim(doc_type)) <> ALL (allowed);

  GET DIAGNOSTICS fixed = ROW_COUNT;
  RAISE NOTICE 'normalized % document row(s) to other', fixed;

  ALTER TABLE public.provider_documents
    ADD CONSTRAINT provider_documents_doc_type_check
    CHECK (doc_type IN (
      'id_card',
      'commercial_register',
      'license',
      'shop_photo',
      'portfolio',
      'profile_photo',
      'other'
    ));
END
$$;

SELECT conname AS constraint_name,
       pg_get_constraintdef(oid) AS definition
  FROM pg_constraint
 WHERE conrelid = 'public.provider_documents'::regclass
   AND contype = 'c';

SELECT doc_type, count(*) AS documents
  FROM public.provider_documents
 GROUP BY doc_type
 ORDER BY doc_type;
