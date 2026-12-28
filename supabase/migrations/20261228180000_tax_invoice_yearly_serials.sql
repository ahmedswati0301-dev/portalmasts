BEGIN;

DO $$
DECLARE
  constraint_record record;
BEGIN
  FOR constraint_record IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.document_number_registry'::regclass
      AND contype = 'u'
      AND pg_get_constraintdef(oid) LIKE '%serial_number%'
  LOOP
    EXECUTE format(
      'ALTER TABLE public.document_number_registry DROP CONSTRAINT %I',
      constraint_record.conname
    );
  END LOOP;
END;
$$;

DROP INDEX IF EXISTS public.document_number_registry_company_doc_type_tax_year_serial_key;

CREATE UNIQUE INDEX IF NOT EXISTS document_number_registry_company_doc_type_tax_year_month_serial_key
  ON public.document_number_registry (
    company_id,
    doc_type,
    (pg_catalog.date_part('year', document_date)::smallint),
    (pg_catalog.date_part('month', document_date)::smallint),
    serial_number
  )
  WHERE doc_type = 'tax_invoice';

CREATE UNIQUE INDEX IF NOT EXISTS document_number_registry_company_doc_type_serial_key
  ON public.document_number_registry (company_id, doc_type, serial_number)
  WHERE doc_type <> 'tax_invoice';

CREATE OR REPLACE FUNCTION public.reserve_document_number(
  p_doc_type text,
  p_document_id uuid,
  p_document_date date,
  p_serial_number integer,
  p_manual_serial boolean,
  p_is_existing boolean
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_company_id uuid := public.my_company_id();
  v_last_serial integer;
  v_serial integer;
  v_existing_serial integer;
  v_prefix text;
  v_document_number text;
BEGIN
  IF auth.uid() IS NULL OR v_company_id IS NULL THEN
    RAISE EXCEPTION 'An approved company membership is required to reserve document numbers.'
      USING ERRCODE = '42501';
  END IF;
  IF p_doc_type NOT IN ('tax_invoice', 'quotation', 'delivery_note')
     OR p_document_id IS NULL
     OR p_document_date IS NULL
     OR p_serial_number IS NULL
     OR p_serial_number NOT BETWEEN 1 AND 99999
     OR p_manual_serial IS NULL
     OR p_is_existing IS NULL THEN
    RAISE EXCEPTION 'Document numbering details are invalid.'
      USING ERRCODE = '22023';
  END IF;

  v_prefix := CASE p_doc_type
    WHEN 'tax_invoice' THEN 'MASTS-INV-'
    WHEN 'quotation' THEN 'MASTS-QT-'
    ELSE 'MASTS-DN-'
  END;

  INSERT INTO public.document_number_sequences (company_id, doc_type)
  VALUES (v_company_id, p_doc_type)
  ON CONFLICT (company_id, doc_type) DO NOTHING;

  IF p_doc_type = 'tax_invoice' THEN
    SELECT COALESCE(MAX(r.serial_number), 0)
    INTO v_last_serial
    FROM public.document_number_registry AS r
    WHERE r.company_id = v_company_id
      AND r.doc_type = p_doc_type
      AND pg_catalog.date_part('year', r.document_date) = pg_catalog.date_part('year', p_document_date)
      AND pg_catalog.date_part('month', r.document_date) = pg_catalog.date_part('month', p_document_date);
  ELSE
    SELECT s.last_serial
    INTO v_last_serial
    FROM public.document_number_sequences AS s
    WHERE s.company_id = v_company_id
      AND s.doc_type = p_doc_type
    FOR UPDATE;
  END IF;

  SELECT r.serial_number
  INTO v_existing_serial
  FROM public.document_number_registry AS r
  WHERE r.company_id = v_company_id
    AND r.doc_type = p_doc_type
    AND r.document_id = p_document_id
  FOR UPDATE;

  IF FOUND AND NOT p_manual_serial THEN
    v_serial := v_existing_serial;
  ELSIF p_is_existing OR p_manual_serial THEN
    v_serial := p_serial_number;
  ELSE
    v_serial := GREATEST(v_last_serial + 1, p_serial_number);
  END IF;

  IF NOT p_is_existing AND NOT p_manual_serial AND v_existing_serial IS NULL THEN
    WHILE v_serial <= 99999 AND EXISTS (
      SELECT 1
      FROM public.document_number_registry AS r
      WHERE r.company_id = v_company_id
        AND r.doc_type = p_doc_type
        AND (
          p_doc_type <> 'tax_invoice'
          OR (
            pg_catalog.date_part('year', r.document_date) =
              pg_catalog.date_part('year', p_document_date)
            AND pg_catalog.date_part('month', r.document_date) =
              pg_catalog.date_part('month', p_document_date)
          )
        )
        AND r.serial_number = v_serial
        AND r.document_id <> p_document_id
    )
    LOOP
      v_serial := v_serial + 1;
    END LOOP;
  END IF;

  IF v_serial NOT BETWEEN 1 AND 99999 THEN
    RAISE EXCEPTION 'The % document serial range is exhausted (99999).', p_doc_type
      USING ERRCODE = '22003';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM public.document_number_registry AS r
    WHERE r.company_id = v_company_id
      AND r.doc_type = p_doc_type
      AND (
        p_doc_type <> 'tax_invoice'
        OR (
          pg_catalog.date_part('year', r.document_date) =
            pg_catalog.date_part('year', p_document_date)
          AND pg_catalog.date_part('month', r.document_date) =
            pg_catalog.date_part('month', p_document_date)
        )
      )
      AND r.serial_number = v_serial
      AND r.document_id <> p_document_id
  ) THEN
    RAISE EXCEPTION 'Serial % is already reserved for another %.', v_serial, p_doc_type
      USING ERRCODE = '23505';
  END IF;

  v_document_number := v_prefix
    || pg_catalog.to_char(p_document_date, 'YY')
    || '-'
    || CASE pg_catalog.date_part('month', p_document_date)::int
         WHEN 1 THEN 'I' WHEN 2 THEN 'II' WHEN 3 THEN 'III'
         WHEN 4 THEN 'IV' WHEN 5 THEN 'V' WHEN 6 THEN 'VI'
         WHEN 7 THEN 'VII' WHEN 8 THEN 'VIII' WHEN 9 THEN 'IX'
         WHEN 10 THEN 'X' WHEN 11 THEN 'XI' ELSE 'XII'
       END
    || '-'
    || pg_catalog.lpad(v_serial::text, 5, '0');

  INSERT INTO public.document_number_registry (
    company_id, doc_type, document_id, document_date, serial_number, document_number
  )
  VALUES (
    v_company_id, p_doc_type, p_document_id, p_document_date, v_serial, v_document_number
  )
  ON CONFLICT (company_id, doc_type, document_id) DO UPDATE
    SET document_date = EXCLUDED.document_date,
        serial_number = EXCLUDED.serial_number,
        document_number = EXCLUDED.document_number,
        updated_at = pg_catalog.now();

  UPDATE public.document_number_sequences
  SET last_serial = GREATEST(last_serial, v_serial),
      updated_at = pg_catalog.now()
  WHERE company_id = v_company_id
    AND doc_type = p_doc_type;

  RETURN v_document_number;
END;
$function$;

ALTER FUNCTION public.reserve_document_number(text, uuid, date, integer, boolean, boolean)
  OWNER TO postgres;
REVOKE ALL ON FUNCTION public.reserve_document_number(text, uuid, date, integer, boolean, boolean)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reserve_document_number(text, uuid, date, integer, boolean, boolean)
  TO authenticated;

COMMIT;
