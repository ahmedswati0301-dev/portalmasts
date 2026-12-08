BEGIN;

ALTER TABLE public.document_number_sequences
  DROP CONSTRAINT document_number_sequences_last_serial_check,
  ADD CONSTRAINT document_number_sequences_last_serial_check
    CHECK (last_serial BETWEEN 0 AND 99999);

ALTER TABLE public.document_number_registry
  DROP CONSTRAINT document_number_registry_serial_number_check,
  ADD CONSTRAINT document_number_registry_serial_number_check
    CHECK (serial_number BETWEEN 1 AND 99999);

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

  SELECT s.last_serial
  INTO v_last_serial
  FROM public.document_number_sequences AS s
  WHERE s.company_id = v_company_id
    AND s.doc_type = p_doc_type
  FOR UPDATE;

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
      AND r.serial_number = v_serial
      AND r.document_id <> p_document_id
  ) THEN
    RAISE EXCEPTION 'Serial % is already reserved for another %.', v_serial, p_doc_type
      USING ERRCODE = '23505';
  END IF;

  v_document_number := v_prefix
    || pg_catalog.to_char(p_document_date, 'YY')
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
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.reserve_document_number(text, uuid, date, integer, boolean, boolean)
  TO authenticated;

COMMIT;
