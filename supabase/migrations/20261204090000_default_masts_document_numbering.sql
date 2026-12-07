CREATE TABLE public.document_number_sequences (
  company_id uuid NOT NULL REFERENCES public.companies (id) ON DELETE RESTRICT,
  doc_type text NOT NULL CHECK (doc_type IN ('tax_invoice', 'quotation', 'delivery_note')),
  last_serial integer NOT NULL DEFAULT 0 CHECK (last_serial BETWEEN 0 AND 9999),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  PRIMARY KEY (company_id, doc_type)
);

CREATE TABLE public.document_number_registry (
  company_id uuid NOT NULL REFERENCES public.companies (id) ON DELETE RESTRICT,
  doc_type text NOT NULL CHECK (doc_type IN ('tax_invoice', 'quotation', 'delivery_note')),
  document_id uuid NOT NULL,
  document_date date NOT NULL,
  serial_number integer NOT NULL CHECK (serial_number BETWEEN 1 AND 9999),
  document_number text NOT NULL,
  reserved_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  PRIMARY KEY (company_id, doc_type, document_id),
  UNIQUE (company_id, doc_type, serial_number),
  UNIQUE (company_id, doc_type, document_number)
);

ALTER TABLE public.document_number_sequences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_number_registry ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.document_number_sequences, public.document_number_registry
  FROM PUBLIC, anon, authenticated, service_role;

INSERT INTO public.document_number_sequences (company_id, doc_type, last_serial)
SELECT
  r.company_id,
  'tax_invoice',
  LEAST(COALESCE(pg_catalog.max(r.serial_number), 0), 9999)::integer
FROM public.serial_registry AS r
WHERE r.doc_type = 'tax_invoice'
  AND r.serial_number IS NOT NULL
GROUP BY r.company_id
ON CONFLICT (company_id, doc_type) DO UPDATE
  SET last_serial = GREATEST(
        public.document_number_sequences.last_serial,
        EXCLUDED.last_serial
      ),
      updated_at = pg_catalog.now();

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
  v_month text;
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
     OR p_serial_number NOT BETWEEN 1 AND 9999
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
  v_month := CASE EXTRACT(MONTH FROM p_document_date)::integer
    WHEN 1 THEN 'I'
    WHEN 2 THEN 'II'
    WHEN 3 THEN 'III'
    WHEN 4 THEN 'IV'
    WHEN 5 THEN 'V'
    WHEN 6 THEN 'VI'
    WHEN 7 THEN 'VII'
    WHEN 8 THEN 'VIII'
    WHEN 9 THEN 'IX'
    WHEN 10 THEN 'X'
    WHEN 11 THEN 'XI'
    WHEN 12 THEN 'XII'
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
    WHILE v_serial <= 9999 AND EXISTS (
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

  IF v_serial NOT BETWEEN 1 AND 9999 THEN
    RAISE EXCEPTION 'The % document serial range is exhausted (9999).', p_doc_type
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
    || v_month
    || '-'
    || pg_catalog.to_char(p_document_date, 'YY')
    || '-'
    || pg_catalog.lpad(v_serial::text, 4, '0');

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

ALTER FUNCTION public.save_invoice(jsonb, jsonb)
  RENAME TO save_invoice_before_masts_numbering;
REVOKE ALL ON FUNCTION public.save_invoice_before_masts_numbering(jsonb, jsonb)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.save_invoice(p_invoice jsonb, p_items jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_company_id uuid := public.my_company_id();
  v_invoice_id uuid;
  v_existing_company_id uuid;
  v_existing_number text;
  v_requested_number text;
  v_saved_number text;
  v_invoice_date date;
  v_preserve_legacy boolean;
  v_has_reservation boolean := false;
  v_invoice_payload jsonb;
  v_number_parts text[];
  v_serial bigint;
BEGIN
  IF auth.uid() IS NULL OR v_company_id IS NULL THEN
    RAISE EXCEPTION 'An approved company membership is required to manage invoices.'
      USING ERRCODE = '42501';
  END IF;
  IF pg_catalog.jsonb_typeof(p_invoice) IS DISTINCT FROM 'object'
     OR pg_catalog.jsonb_typeof(p_items) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'p_invoice must be an object and p_items must be an array.'
      USING ERRCODE = '22023';
  END IF;

  v_invoice_id := NULLIF(p_invoice ->> 'id', '')::uuid;
  IF v_invoice_id IS NULL THEN
    v_invoice_id := pg_catalog.gen_random_uuid();
  END IF;
  v_requested_number := NULLIF(
    pg_catalog.btrim(COALESCE(p_invoice ->> 'invoice_number', p_invoice ->> 'number', '')),
    ''
  );
  v_invoice_date := COALESCE(p_invoice ->> 'date', p_invoice ->> 'invoice_date')::date;
  v_preserve_legacy := COALESCE(
    NULLIF(p_invoice ->> 'preserve_legacy_number', '')::boolean,
    false
  );

  IF v_requested_number IS NULL OR v_invoice_date IS NULL THEN
    RAISE EXCEPTION 'Invoice number and date are required.'
      USING ERRCODE = '22023';
  END IF;

  SELECT i.company_id, i.invoice_number
  INTO v_existing_company_id, v_existing_number
  FROM public.invoices AS i
  WHERE i.id = v_invoice_id
  FOR UPDATE;

  IF FOUND AND v_existing_company_id IS DISTINCT FROM v_company_id THEN
    RAISE EXCEPTION 'Invoices cannot be changed across companies.'
      USING ERRCODE = '42501';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.document_number_registry AS r
    WHERE r.company_id = v_company_id
      AND r.doc_type = 'tax_invoice'
      AND r.document_id = v_invoice_id
      AND r.document_date = v_invoice_date
      AND r.document_number = v_requested_number
  )
  INTO v_has_reservation;

  IF v_existing_number IS NOT NULL THEN
    IF v_requested_number IS DISTINCT FROM v_existing_number AND NOT v_has_reservation THEN
      RAISE EXCEPTION 'A changed invoice number must be reserved using the fixed MASTS format.'
        USING ERRCODE = '22023';
    END IF;
    v_invoice_payload := p_invoice;
    IF v_requested_number IS DISTINCT FROM v_existing_number THEN
      v_invoice_payload := pg_catalog.jsonb_set(
        p_invoice,
        '{invoice_number}',
        pg_catalog.to_jsonb(v_existing_number),
        true
      );
    END IF;
  ELSE
    IF NOT v_has_reservation AND NOT v_preserve_legacy THEN
      RAISE EXCEPTION 'A new invoice number must be reserved using the fixed MASTS format.'
        USING ERRCODE = '22023';
    END IF;
    v_invoice_payload := p_invoice;
  END IF;

  v_invoice_id := public.save_invoice_before_masts_numbering(v_invoice_payload, p_items);

  SELECT i.invoice_number
  INTO v_saved_number
  FROM public.invoices AS i
  WHERE i.id = v_invoice_id
    AND i.company_id = v_company_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'The saved invoice could not be found in the approved company.'
      USING ERRCODE = '42501';
  END IF;

  IF v_saved_number IS DISTINCT FROM v_requested_number THEN
    UPDATE public.invoices
    SET invoice_number = v_requested_number,
        updated_at = pg_catalog.now()
    WHERE id = v_invoice_id
      AND company_id = v_company_id;

    v_number_parts := pg_catalog.regexp_match(v_requested_number, '^(.*?)([0-9]+)$');
    IF v_number_parts IS NOT NULL THEN
      v_serial := v_number_parts[2]::bigint;
      UPDATE public.serial_registry
      SET prefix = v_number_parts[1],
          serial_number = v_serial,
          invoice_number = v_requested_number
      WHERE invoice_id = v_invoice_id
        AND company_id = v_company_id
        AND doc_type = 'tax_invoice';

      IF NOT FOUND THEN
        INSERT INTO public.serial_registry (
          company_id, doc_type, prefix, serial_number, invoice_number, invoice_id
        )
        VALUES (
          v_company_id, 'tax_invoice', v_number_parts[1], v_serial,
          v_requested_number, v_invoice_id
        );
      END IF;

      INSERT INTO public.document_number_sequences (company_id, doc_type, last_serial)
      VALUES (
        v_company_id,
        'tax_invoice',
        LEAST(v_serial, 9999)::integer
      )
      ON CONFLICT (company_id, doc_type) DO UPDATE
        SET last_serial = GREATEST(
              public.document_number_sequences.last_serial,
              EXCLUDED.last_serial
            ),
            updated_at = pg_catalog.now();
    END IF;
  END IF;

  RETURN v_invoice_id;
END;
$function$;
ALTER FUNCTION public.save_invoice(jsonb, jsonb) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.save_invoice(jsonb, jsonb)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.save_invoice(jsonb, jsonb) TO authenticated;
