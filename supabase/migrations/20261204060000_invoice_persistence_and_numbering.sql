BEGIN;

DO $preflight$
DECLARE
  v_save_invoice oid := pg_catalog.to_regprocedure('public.save_invoice(jsonb,jsonb)');
  v_missing_columns text;
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'Apply this migration as the Supabase postgres role.';
  END IF;
  IF pg_catalog.to_regclass('public.invoices') IS NULL
     OR pg_catalog.to_regclass('public.invoice_items') IS NULL
     OR pg_catalog.to_regclass('public.companies') IS NULL
     OR pg_catalog.to_regclass('public.profit_loss_records') IS NULL
     OR pg_catalog.to_regclass('public.profit_loss_cost_items') IS NULL
     OR pg_catalog.to_regprocedure('public.my_company_id()') IS NULL THEN
    RAISE EXCEPTION
      'Apply the invoice, company authorization, and Profit & Loss migrations before this migration.';
  END IF;

  IF v_save_invoice IS NOT NULL
     AND (
       pg_catalog.pg_get_function_result(v_save_invoice) <> 'uuid'
       OR (SELECT p.proargnames FROM pg_catalog.pg_proc AS p WHERE p.oid = v_save_invoice)
          IS DISTINCT FROM ARRAY['p_invoice', 'p_items']::text[]
     ) THEN
    RAISE EXCEPTION
      'Existing public.save_invoice(jsonb,jsonb) has an incompatible return type or parameter names.';
  END IF;

  WITH expected(table_name, column_name) AS (
    VALUES
      ('invoices', 'id'),
      ('invoices', 'owner_id'),
      ('invoices', 'company_id'),
      ('invoices', 'invoice_number'),
      ('invoices', 'invoice_date'),
      ('invoices', 'due_date'),
      ('invoices', 'customer_name'),
      ('invoices', 'customer_address'),
      ('invoices', 'customer_trn'),
      ('invoices', 'customer_contact'),
      ('invoices', 'customer_phone'),
      ('invoices', 'customer_email'),
      ('invoices', 'po_reference'),
      ('invoices', 'reference'),
      ('invoices', 'payment_terms'),
      ('invoices', 'currency'),
      ('invoices', 'subtotal'),
      ('invoices', 'vat_rate'),
      ('invoices', 'vat_amount'),
      ('invoices', 'grand_total'),
      ('invoices', 'total_cost'),
      ('invoices', 'total_profit'),
      ('invoices', 'status'),
      ('invoices', 'notes'),
      ('invoice_items', 'id'),
      ('invoice_items', 'invoice_id'),
      ('invoice_items', 'item_code'),
      ('invoice_items', 'description'),
      ('invoice_items', 'quantity'),
      ('invoice_items', 'uom'),
      ('invoice_items', 'unit_price'),
      ('invoice_items', 'unit_cost'),
      ('invoice_items', 'vat_rate'),
      ('invoice_items', 'line_total'),
      ('profit_loss_records', 'id'),
      ('profit_loss_records', 'company_id'),
      ('profit_loss_records', 'linked_invoice_id'),
      ('profit_loss_records', 'customer_name'),
      ('profit_loss_records', 'customer_trn'),
      ('profit_loss_records', 'invoice_number'),
      ('profit_loss_records', 'po_number'),
      ('profit_loss_records', 'invoice_date'),
      ('profit_loss_records', 'invoice_amount'),
      ('profit_loss_cost_items', 'id'),
      ('profit_loss_cost_items', 'record_id'),
      ('profit_loss_cost_items', 'label'),
      ('profit_loss_cost_items', 'amount'),
      ('profit_loss_cost_items', 'line_number')
  )
  SELECT pg_catalog.string_agg(
    pg_catalog.format('%I.%I', e.table_name, e.column_name),
    ', ' ORDER BY e.table_name, e.column_name
  )
  INTO v_missing_columns
  FROM expected AS e
  WHERE NOT EXISTS (
    SELECT 1
    FROM information_schema.columns AS c
    WHERE c.table_schema = 'public'
      AND c.table_name = e.table_name
      AND c.column_name = e.column_name
  );
  IF v_missing_columns IS NOT NULL THEN
    RAISE EXCEPTION 'Schema preflight failed; missing columns: %.', v_missing_columns;
  END IF;

  IF NOT (
    SELECT relrowsecurity FROM pg_catalog.pg_class
    WHERE oid = 'public.invoices'::pg_catalog.regclass
  ) OR NOT (
    SELECT relrowsecurity FROM pg_catalog.pg_class
    WHERE oid = 'public.invoice_items'::pg_catalog.regclass
  ) OR NOT (
    SELECT relrowsecurity FROM pg_catalog.pg_class
    WHERE oid = 'public.profit_loss_records'::pg_catalog.regclass
  ) OR NOT (
    SELECT relrowsecurity FROM pg_catalog.pg_class
    WHERE oid = 'public.profit_loss_cost_items'::pg_catalog.regclass
  ) THEN
    RAISE EXCEPTION 'RLS must remain enabled on invoice and Profit & Loss tables.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.invoices
    GROUP BY company_id, pg_catalog.lower(pg_catalog.btrim(invoice_number))
    HAVING pg_catalog.count(*) > 1
  ) THEN
    RAISE EXCEPTION
      'Existing invoices contain duplicate invoice numbers within a company; resolve them before reserving serials.';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM public.invoices AS i
    CROSS JOIN LATERAL (
      SELECT pg_catalog.regexp_match(i.invoice_number, '^(.*?)([0-9]+)$') AS parts
    ) AS m
    WHERE m.parts IS NOT NULL
    GROUP BY i.company_id, m.parts[1], m.parts[2]::bigint
    HAVING pg_catalog.count(*) > 1
  ) THEN
    RAISE EXCEPTION
      'Existing invoices reuse the same numeric serial for a prefix; resolve them before reserving serials.';
  END IF;
END;
$preflight$;

ALTER TABLE public.invoices
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

CREATE INDEX IF NOT EXISTS invoices_company_active_date_idx
  ON public.invoices (company_id, invoice_date DESC)
  WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS invoices_company_invoice_number_key
  ON public.invoices (company_id, pg_catalog.lower(pg_catalog.btrim(invoice_number)));

CREATE TABLE public.doc_sequences (
  company_id uuid NOT NULL REFERENCES public.companies (id) ON DELETE RESTRICT,
  doc_type text NOT NULL CHECK (doc_type = 'tax_invoice'),
  prefix text NOT NULL,
  last_serial bigint NOT NULL DEFAULT 0 CHECK (last_serial >= 0),
  padding_width integer NOT NULL DEFAULT 5 CHECK (padding_width BETWEEN 1 AND 30),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  PRIMARY KEY (company_id, doc_type, prefix)
);

CREATE TABLE public.serial_registry (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies (id) ON DELETE RESTRICT,
  doc_type text NOT NULL CHECK (doc_type = 'tax_invoice'),
  prefix text NOT NULL,
  serial_number bigint CHECK (serial_number IS NULL OR serial_number >= 0),
  invoice_number text NOT NULL,
  invoice_id uuid REFERENCES public.invoices (id) ON DELETE SET NULL,
  reserved_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE UNIQUE INDEX serial_registry_company_invoice_number_key
  ON public.serial_registry (company_id, doc_type, pg_catalog.lower(invoice_number));
CREATE UNIQUE INDEX serial_registry_company_serial_key
  ON public.serial_registry (company_id, doc_type, prefix, serial_number)
  WHERE serial_number IS NOT NULL;
CREATE UNIQUE INDEX serial_registry_invoice_id_key
  ON public.serial_registry (invoice_id)
  WHERE invoice_id IS NOT NULL;

ALTER TABLE public.doc_sequences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.serial_registry ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.doc_sequences, public.serial_registry
  FROM PUBLIC, anon, authenticated, service_role;

DO $cost_source_column$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'profit_loss_cost_items'
      AND column_name = 'source_invoice_item_id'
  ) THEN
    ALTER TABLE public.profit_loss_cost_items
      ADD COLUMN source_invoice_item_id uuid
      REFERENCES public.invoice_items (id) ON DELETE CASCADE;
  END IF;
END;
$cost_source_column$;

CREATE UNIQUE INDEX IF NOT EXISTS profit_loss_cost_items_invoice_source_key
  ON public.profit_loss_cost_items (source_invoice_item_id)
  WHERE source_invoice_item_id IS NOT NULL;

DO $serial_backfill$
DECLARE
  v_duplicates boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM public.invoices AS i
    GROUP BY i.company_id, i.invoice_number
    HAVING pg_catalog.count(*) > 1
  ) INTO v_duplicates;
  IF v_duplicates THEN
    RAISE EXCEPTION 'Existing invoice numbers are duplicated and cannot be reserved safely.';
  END IF;

  INSERT INTO public.serial_registry (
    company_id, doc_type, prefix, serial_number, invoice_number, invoice_id
  )
  SELECT
    i.company_id,
    'tax_invoice',
    COALESCE(m.parts[1], i.invoice_number),
    CASE WHEN m.parts[2] IS NULL THEN NULL ELSE m.parts[2]::bigint END,
    i.invoice_number,
    i.id
  FROM public.invoices AS i
  CROSS JOIN LATERAL (
    SELECT pg_catalog.regexp_match(i.invoice_number, '^(.*?)([0-9]+)$') AS parts
  ) AS m;

  INSERT INTO public.doc_sequences (
    company_id, doc_type, prefix, last_serial, padding_width
  )
  SELECT
    r.company_id,
    r.doc_type,
    r.prefix,
    COALESCE(pg_catalog.max(r.serial_number), 0),
    COALESCE(pg_catalog.max(pg_catalog.length(r.serial_number::text)), 5)
  FROM public.serial_registry AS r
  WHERE r.serial_number IS NOT NULL
  GROUP BY r.company_id, r.doc_type, r.prefix
  ON CONFLICT (company_id, doc_type, prefix) DO UPDATE
    SET last_serial = GREATEST(public.doc_sequences.last_serial, EXCLUDED.last_serial),
        padding_width = GREATEST(public.doc_sequences.padding_width, EXCLUDED.padding_width),
        updated_at = pg_catalog.now();
END;
$serial_backfill$;

CREATE OR REPLACE FUNCTION public.peek_next_serial(
  p_prefix text,
  p_padding_width integer DEFAULT 5
)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_company_id uuid := public.my_company_id();
  v_last_serial bigint;
  v_width integer;
BEGIN
  IF auth.uid() IS NULL OR v_company_id IS NULL THEN
    RAISE EXCEPTION 'An approved company membership is required to view invoice numbering.'
      USING ERRCODE = '42501';
  END IF;
  IF p_prefix IS NULL OR p_padding_width IS NULL
     OR p_padding_width < 1 OR p_padding_width > 30 THEN
    RAISE EXCEPTION 'Invoice prefix and padding width are invalid.'
      USING ERRCODE = '22023';
  END IF;

  SELECT s.last_serial, s.padding_width
  INTO v_last_serial, v_width
  FROM public.doc_sequences AS s
  WHERE s.company_id = v_company_id
    AND s.doc_type = 'tax_invoice'
    AND s.prefix = p_prefix;

  v_last_serial := COALESCE(v_last_serial, 0) + 1;
  v_width := GREATEST(COALESCE(v_width, p_padding_width), pg_catalog.length(v_last_serial::text));
  RETURN p_prefix || pg_catalog.lpad(v_last_serial::text, v_width, '0');
END;
$function$;
ALTER FUNCTION public.peek_next_serial(text, integer) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.peek_next_serial(text, integer)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.peek_next_serial(text, integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.update_doc_sequence(
  p_prefix text,
  p_serial bigint,
  p_padding_width integer
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_company_id uuid := public.my_company_id();
BEGIN
  IF auth.uid() IS NULL OR v_company_id IS NULL THEN
    RAISE EXCEPTION 'An approved company membership is required to reserve invoice numbers.'
      USING ERRCODE = '42501';
  END IF;
  IF p_prefix IS NULL OR p_serial IS NULL OR p_serial < 1
     OR p_padding_width IS NULL OR p_padding_width < 1 OR p_padding_width > 30 THEN
    RAISE EXCEPTION 'Invoice serial details are invalid.' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.doc_sequences (
    company_id, doc_type, prefix, last_serial, padding_width, updated_at
  )
  VALUES (
    v_company_id, 'tax_invoice', p_prefix, p_serial,
    GREATEST(p_padding_width, pg_catalog.length(p_serial::text)), pg_catalog.now()
  )
  ON CONFLICT (company_id, doc_type, prefix) DO UPDATE
    SET last_serial = GREATEST(public.doc_sequences.last_serial, EXCLUDED.last_serial),
        padding_width = GREATEST(public.doc_sequences.padding_width, EXCLUDED.padding_width),
        updated_at = pg_catalog.now();
END;
$function$;
ALTER FUNCTION public.update_doc_sequence(text, bigint, integer) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.update_doc_sequence(text, bigint, integer)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.sync_invoice_financial_record()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_company_id uuid := public.my_company_id();
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;
  IF v_company_id IS NULL OR NEW.company_id IS DISTINCT FROM v_company_id THEN
    RAISE EXCEPTION 'An approved company membership is required to synchronize Profit & Loss.'
      USING ERRCODE = '42501';
  END IF;
  IF NEW.deleted_at IS NOT NULL OR NEW.status <> 'finalized' THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.profit_loss_records (
    company_id, linked_invoice_id, customer_name, customer_trn,
    invoice_number, po_number, invoice_date, invoice_amount
  )
  VALUES (
    v_company_id, NEW.id, NEW.customer_name, COALESCE(NEW.customer_trn, ''),
    NEW.invoice_number, COALESCE(NEW.po_reference, ''), NEW.invoice_date, NEW.subtotal
  )
  ON CONFLICT (linked_invoice_id) WHERE linked_invoice_id IS NOT NULL DO UPDATE
    SET customer_name = EXCLUDED.customer_name,
        customer_trn = EXCLUDED.customer_trn,
        invoice_number = EXCLUDED.invoice_number,
        po_number = EXCLUDED.po_number,
        invoice_date = EXCLUDED.invoice_date,
        invoice_amount = EXCLUDED.invoice_amount,
        updated_at = pg_catalog.now();

  RETURN NEW;
END;
$function$;
ALTER FUNCTION public.sync_invoice_financial_record() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.sync_invoice_financial_record()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.sync_financial_invoice_costs()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_invoice_id uuid;
  v_item_id uuid;
  v_record_id uuid;
  v_company_id uuid := public.my_company_id();
  v_quantity numeric;
  v_unit_cost numeric;
  v_description text;
  v_line_number integer;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_invoice_id := OLD.invoice_id;
    v_item_id := OLD.id;
  ELSE
    v_invoice_id := NEW.invoice_id;
    v_item_id := NEW.id;
  END IF;

  IF auth.uid() IS NULL THEN
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    END IF;
    RETURN NEW;
  END IF;
  IF v_company_id IS NULL THEN
    RAISE EXCEPTION 'An approved company membership is required to synchronize invoice costs.'
      USING ERRCODE = '42501';
  END IF;

  SELECT p.id
  INTO v_record_id
  FROM public.profit_loss_records AS p
  WHERE p.linked_invoice_id = v_invoice_id
    AND p.company_id = v_company_id;

  IF v_record_id IS NULL THEN
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    DELETE FROM public.profit_loss_cost_items
    WHERE source_invoice_item_id = v_item_id;
    RETURN OLD;
  END IF;

  IF NEW.unit_cost IS NULL THEN
    DELETE FROM public.profit_loss_cost_items
    WHERE source_invoice_item_id = v_item_id;
    RETURN NEW;
  END IF;

  v_quantity := NEW.quantity;
  v_unit_cost := NEW.unit_cost;
  v_description := COALESCE(NULLIF(pg_catalog.btrim(NEW.description), ''), 'Invoice item');

  SELECT COALESCE(pg_catalog.max(c.line_number) + 1, 0)
  INTO v_line_number
  FROM public.profit_loss_cost_items AS c
  WHERE c.record_id = v_record_id;

  INSERT INTO public.profit_loss_cost_items (
    record_id, source_invoice_item_id, label, amount, line_number
  )
  VALUES (
    v_record_id, v_item_id, 'Invoice item: ' || v_description,
    pg_catalog.round(v_quantity * v_unit_cost, 2), v_line_number
  )
  ON CONFLICT (source_invoice_item_id) WHERE source_invoice_item_id IS NOT NULL DO UPDATE
    SET label = EXCLUDED.label,
        amount = EXCLUDED.amount;

  RETURN NEW;
END;
$function$;
ALTER FUNCTION public.sync_financial_invoice_costs() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.sync_financial_invoice_costs()
  FROM PUBLIC, anon, authenticated, service_role;

DROP TRIGGER IF EXISTS invoices_sync_financial_record ON public.invoices;
CREATE TRIGGER invoices_sync_financial_record
AFTER INSERT OR UPDATE ON public.invoices
FOR EACH ROW EXECUTE FUNCTION public.sync_invoice_financial_record();

DROP TRIGGER IF EXISTS invoice_items_sync_financial_costs ON public.invoice_items;
CREATE TRIGGER invoice_items_sync_financial_costs
AFTER INSERT OR UPDATE OR DELETE ON public.invoice_items
FOR EACH ROW EXECUTE FUNCTION public.sync_financial_invoice_costs();

CREATE OR REPLACE FUNCTION public.refresh_invoice_financial_costs(p_invoice_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_company_id uuid := public.my_company_id();
  v_record_id uuid;
  v_invoice_status text;
  v_deleted_at timestamptz;
  v_item record;
  v_cost_item_id uuid;
  v_line_number integer;
BEGIN
  IF auth.uid() IS NULL OR v_company_id IS NULL THEN
    RAISE EXCEPTION 'An approved company membership is required to synchronize invoice costs.'
      USING ERRCODE = '42501';
  END IF;

  SELECT i.status, i.deleted_at
  INTO v_invoice_status, v_deleted_at
  FROM public.invoices AS i
  WHERE i.id = p_invoice_id
    AND i.company_id = v_company_id;
  IF NOT FOUND OR v_invoice_status <> 'finalized' OR v_deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'A linked invoice must be active and finalized.'
      USING ERRCODE = '42501';
  END IF;

  SELECT r.id
  INTO v_record_id
  FROM public.profit_loss_records AS r
  WHERE r.linked_invoice_id = p_invoice_id
    AND r.company_id = v_company_id;
  IF v_record_id IS NULL THEN
    RETURN;
  END IF;

  DELETE FROM public.profit_loss_cost_items AS c
  WHERE c.record_id = v_record_id
    AND c.source_invoice_item_id IS NOT NULL
    AND NOT EXISTS (
      SELECT 1
      FROM public.invoice_items AS i
      WHERE i.id = c.source_invoice_item_id
        AND i.invoice_id = p_invoice_id
        AND i.unit_cost IS NOT NULL
    );

  FOR v_item IN
    SELECT i.id, i.description, i.quantity, i.unit_cost
    FROM public.invoice_items AS i
    WHERE i.invoice_id = p_invoice_id
      AND i.unit_cost IS NOT NULL
    ORDER BY i.id
  LOOP
    SELECT c.id
    INTO v_cost_item_id
    FROM public.profit_loss_cost_items AS c
    WHERE c.source_invoice_item_id = v_item.id;

    IF FOUND THEN
      UPDATE public.profit_loss_cost_items
      SET label = 'Invoice item: ' || COALESCE(
            NULLIF(pg_catalog.btrim(v_item.description), ''),
            'Invoice item'
          ),
          amount = pg_catalog.round(v_item.quantity * v_item.unit_cost, 2)
      WHERE id = v_cost_item_id;
    ELSE
      SELECT COALESCE(pg_catalog.max(c.line_number) + 1, 0)
      INTO v_line_number
      FROM public.profit_loss_cost_items AS c
      WHERE c.record_id = v_record_id;

      INSERT INTO public.profit_loss_cost_items (
        record_id, source_invoice_item_id, label, amount, line_number
      )
      VALUES (
        v_record_id,
        v_item.id,
        'Invoice item: ' || COALESCE(
          NULLIF(pg_catalog.btrim(v_item.description), ''),
          'Invoice item'
        ),
        pg_catalog.round(v_item.quantity * v_item.unit_cost, 2),
        v_line_number
      );
    END IF;
  END LOOP;
END;
$function$;
ALTER FUNCTION public.refresh_invoice_financial_costs(uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.refresh_invoice_financial_costs(uuid)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.save_invoice(p_invoice jsonb, p_items jsonb)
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
  v_existing_total_cost numeric;
  v_invoice_number text;
  v_number_parts text[];
  v_prefix text;
  v_requested_serial bigint;
  v_serial bigint;
  v_last_serial bigint;
  v_padding_width integer;
  v_item jsonb;
  v_item_id uuid;
  v_quantity numeric;
  v_price numeric;
  v_unit_cost numeric;
  v_line_total numeric;
  v_subtotal numeric := 0;
  v_total_cost numeric := 0;
  v_has_missing_cost boolean := false;
  v_vat_rate numeric;
  v_vat_amount numeric;
  v_grand_total numeric;
  v_invoice_date date;
  v_customer_name text;
  v_customer_address text;
  v_status text;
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
  IF COALESCE(NULLIF(p_invoice ->> 'discount', '')::numeric, 0) <> 0 THEN
    RAISE EXCEPTION
      'Cannot save a non-zero discount: public.invoices has no discount column or supported discount calculation.'
      USING ERRCODE = '22023';
  END IF;

  v_invoice_id := NULLIF(p_invoice ->> 'id', '')::uuid;
  IF v_invoice_id IS NULL THEN
    v_invoice_id := pg_catalog.gen_random_uuid();
  END IF;

  SELECT i.company_id, i.invoice_number, i.total_cost
  INTO v_existing_company_id, v_existing_number, v_existing_total_cost
  FROM public.invoices AS i
  WHERE i.id = v_invoice_id
  FOR UPDATE;

  IF FOUND AND v_existing_company_id IS DISTINCT FROM v_company_id THEN
    RAISE EXCEPTION 'Invoices cannot be changed across companies.'
      USING ERRCODE = '42501';
  END IF;

  IF FOUND THEN
    v_invoice_number := v_existing_number;
    IF NULLIF(COALESCE(p_invoice ->> 'invoice_number', p_invoice ->> 'number'), '')
       IS DISTINCT FROM v_existing_number THEN
      RAISE EXCEPTION 'An existing invoice number cannot be changed.'
        USING ERRCODE = '22023';
    END IF;
  ELSE
    v_invoice_number := NULLIF(
      pg_catalog.btrim(COALESCE(p_invoice ->> 'invoice_number', p_invoice ->> 'number', '')),
      ''
    );
    v_number_parts := pg_catalog.regexp_match(v_invoice_number, '^(.*?)([0-9]+)$');
    IF v_number_parts IS NULL THEN
      RAISE EXCEPTION 'A new invoice number must end with a numeric serial.'
        USING ERRCODE = '22023';
    END IF;
    v_prefix := v_number_parts[1];
    v_requested_serial := v_number_parts[2]::bigint;
    v_padding_width := pg_catalog.length(v_number_parts[2]);

    INSERT INTO public.doc_sequences (
      company_id, doc_type, prefix, last_serial, padding_width
    )
    VALUES (v_company_id, 'tax_invoice', v_prefix, 0, v_padding_width)
    ON CONFLICT (company_id, doc_type, prefix) DO NOTHING;

    SELECT s.last_serial, s.padding_width
    INTO v_last_serial, v_padding_width
    FROM public.doc_sequences AS s
    WHERE s.company_id = v_company_id
      AND s.doc_type = 'tax_invoice'
      AND s.prefix = v_prefix
    FOR UPDATE;

    v_serial := GREATEST(v_last_serial + 1, v_requested_serial);
    LOOP
      v_invoice_number := v_prefix
        || pg_catalog.lpad(
          v_serial::text,
          GREATEST(v_padding_width, pg_catalog.length(v_serial::text)),
          '0'
        );
      EXIT WHEN NOT EXISTS (
        SELECT 1
        FROM public.serial_registry AS r
        WHERE r.company_id = v_company_id
          AND r.doc_type = 'tax_invoice'
          AND pg_catalog.lower(r.invoice_number) = pg_catalog.lower(v_invoice_number)
      );
      v_serial := v_serial + 1;
    END LOOP;

    PERFORM public.update_doc_sequence(
      v_prefix,
      v_serial,
      GREATEST(v_padding_width, pg_catalog.length(v_serial::text))
    );
  END IF;

  v_invoice_date := COALESCE(p_invoice ->> 'date', p_invoice ->> 'invoice_date')::date;
  v_customer_name := pg_catalog.btrim(COALESCE(
    p_invoice #>> '{customer,name}',
    p_invoice ->> 'customer_name',
    ''
  ));
  v_customer_address := COALESCE(
    p_invoice #>> '{customer,address}',
    p_invoice ->> 'customer_address',
    ''
  );
  v_vat_rate := COALESCE(
    NULLIF(COALESCE(p_invoice ->> 'vatRate', p_invoice ->> 'vat_rate'), '')::numeric,
    0
  );
  v_status := COALESCE(NULLIF(p_invoice ->> 'status', ''), 'finalized');

  IF v_invoice_date IS NULL OR v_customer_name = '' THEN
    RAISE EXCEPTION 'Invoice date and customer name are required.' USING ERRCODE = '22023';
  END IF;
  IF v_vat_rate < 0 OR v_vat_rate > 100 THEN
    RAISE EXCEPTION 'VAT rate must be between 0 and 100.' USING ERRCODE = '22023';
  END IF;
  IF v_status NOT IN ('draft', 'finalized', 'cancelled') THEN
    RAISE EXCEPTION 'Invoice status is invalid.' USING ERRCODE = '22023';
  END IF;

  FOR v_item IN SELECT value FROM pg_catalog.jsonb_array_elements(p_items)
  LOOP
    IF pg_catalog.jsonb_typeof(v_item) IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION 'Each invoice item must be an object.' USING ERRCODE = '22023';
    END IF;
    v_quantity := COALESCE(
      NULLIF(v_item ->> 'qty', '')::numeric,
      NULLIF(v_item ->> 'quantity', '')::numeric
    );
    v_price := COALESCE(
      NULLIF(v_item ->> 'price', '')::numeric,
      NULLIF(v_item ->> 'unit_price', '')::numeric
    );
    v_unit_cost := NULLIF(
      COALESCE(v_item ->> 'unitCost', v_item ->> 'unit_cost', ''),
      ''
    )::numeric;
    IF v_unit_cost IS NULL THEN
      v_has_missing_cost := true;
    END IF;
    IF v_quantity IS NULL OR v_quantity < 0
       OR v_quantity::text IN ('NaN', 'Infinity', '-Infinity')
       OR v_price IS NULL OR v_price < 0
       OR v_price::text IN ('NaN', 'Infinity', '-Infinity')
       OR (v_unit_cost IS NOT NULL AND (
         v_unit_cost < 0 OR v_unit_cost::text IN ('NaN', 'Infinity', '-Infinity')
       )) THEN
      RAISE EXCEPTION 'Invoice item quantities and prices must be valid non-negative numbers.'
        USING ERRCODE = '22023';
    END IF;

    v_line_total := pg_catalog.round(v_quantity * v_price, 2);
    v_subtotal := v_subtotal + v_line_total;
    v_total_cost := v_total_cost
      + pg_catalog.round(v_quantity * COALESCE(v_unit_cost, 0), 2);
  END LOOP;

  IF v_has_missing_cost THEN
    IF v_existing_number IS NULL THEN
      RAISE EXCEPTION 'A unit cost is required for every item on a new invoice.'
        USING ERRCODE = '22023';
    END IF;
    v_total_cost := COALESCE(NULLIF(v_existing_total_cost, 0), v_total_cost);
  END IF;

  v_subtotal := pg_catalog.round(v_subtotal, 2);
  v_total_cost := pg_catalog.round(v_total_cost, 2);
  v_vat_amount := pg_catalog.round(v_subtotal * v_vat_rate / 100, 2);
  v_grand_total := pg_catalog.round(v_subtotal + v_vat_amount, 2);

  INSERT INTO public.invoices (
    id, owner_id, company_id, invoice_number, invoice_date, due_date,
    customer_name, customer_address, customer_trn, customer_contact,
    customer_phone, customer_email, po_reference, reference, payment_terms,
    currency, subtotal, vat_rate, vat_amount, grand_total, total_cost,
    total_profit, status, notes, deleted_at
  )
  VALUES (
    v_invoice_id,
    auth.uid(),
    v_company_id,
    v_invoice_number,
    v_invoice_date,
    NULLIF(COALESCE(p_invoice ->> 'dueDate', p_invoice ->> 'due_date'), '')::date,
    v_customer_name,
    v_customer_address,
    NULLIF(COALESCE(p_invoice #>> '{customer,trn}', p_invoice ->> 'customer_trn'), ''),
    NULLIF(COALESCE(
      p_invoice #>> '{customer,contact}',
      p_invoice ->> 'customer_contact',
      ''
    ), ''),
    NULLIF(COALESCE(p_invoice #>> '{customer,phone}', p_invoice ->> 'customer_phone'), ''),
    NULLIF(COALESCE(p_invoice #>> '{customer,email}', p_invoice ->> 'customer_email'), ''),
    NULLIF(COALESCE(p_invoice ->> 'reference', p_invoice ->> 'po_reference'), ''),
    NULLIF(COALESCE(p_invoice ->> 'poNumber', p_invoice ->> 'reference_text'), ''),
    NULLIF(COALESCE(p_invoice ->> 'paymentTerms', p_invoice ->> 'payment_terms'), ''),
    COALESCE(NULLIF(p_invoice ->> 'currency', ''), 'AED'),
    v_subtotal,
    v_vat_rate,
    v_vat_amount,
    v_grand_total,
    v_total_cost,
    pg_catalog.round(v_subtotal - v_total_cost, 2),
    v_status,
    NULLIF(p_invoice ->> 'notes', ''),
    NULL
  )
  ON CONFLICT (id) DO UPDATE SET
    owner_id = auth.uid(),
    invoice_number = EXCLUDED.invoice_number,
    invoice_date = EXCLUDED.invoice_date,
    due_date = EXCLUDED.due_date,
    customer_name = EXCLUDED.customer_name,
    customer_address = EXCLUDED.customer_address,
    customer_trn = EXCLUDED.customer_trn,
    customer_contact = EXCLUDED.customer_contact,
    customer_phone = EXCLUDED.customer_phone,
    customer_email = EXCLUDED.customer_email,
    po_reference = EXCLUDED.po_reference,
    reference = EXCLUDED.reference,
    payment_terms = EXCLUDED.payment_terms,
    currency = EXCLUDED.currency,
    subtotal = EXCLUDED.subtotal,
    vat_rate = EXCLUDED.vat_rate,
    vat_amount = EXCLUDED.vat_amount,
    grand_total = EXCLUDED.grand_total,
    total_cost = EXCLUDED.total_cost,
    total_profit = EXCLUDED.total_profit,
    status = EXCLUDED.status,
    notes = EXCLUDED.notes,
    updated_at = pg_catalog.now()
  WHERE public.invoices.company_id = v_company_id
    AND public.invoices.deleted_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invoice was not saved in the approved company.'
      USING ERRCODE = '42501';
  END IF;

  IF v_existing_number IS NULL THEN
    INSERT INTO public.serial_registry (
      company_id, doc_type, prefix, serial_number, invoice_number, invoice_id
    )
    VALUES (
      v_company_id, 'tax_invoice', v_prefix, v_serial, v_invoice_number, v_invoice_id
    );
  END IF;

  DELETE FROM public.invoice_items WHERE invoice_id = v_invoice_id;
  FOR v_item IN SELECT value FROM pg_catalog.jsonb_array_elements(p_items)
  LOOP
    v_item_id := COALESCE(NULLIF(v_item ->> 'id', '')::uuid, pg_catalog.gen_random_uuid());
    v_quantity := COALESCE(
      NULLIF(v_item ->> 'qty', '')::numeric,
      NULLIF(v_item ->> 'quantity', '')::numeric
    );
    v_price := COALESCE(
      NULLIF(v_item ->> 'price', '')::numeric,
      NULLIF(v_item ->> 'unit_price', '')::numeric
    );
    v_unit_cost := NULLIF(
      COALESCE(v_item ->> 'unitCost', v_item ->> 'unit_cost', ''),
      ''
    )::numeric;
    v_line_total := pg_catalog.round(v_quantity * v_price, 2);

    INSERT INTO public.invoice_items (
      id, invoice_id, item_code, description, quantity, uom,
      unit_price, unit_cost, vat_rate, line_total
    )
    VALUES (
      v_item_id,
      v_invoice_id,
      NULLIF(COALESCE(v_item ->> 'code', v_item ->> 'item_code'), ''),
      COALESCE(v_item ->> 'description', ''),
      v_quantity,
      COALESCE(NULLIF(COALESCE(v_item ->> 'unit', v_item ->> 'uom'), ''), 'ea'),
      v_price,
      v_unit_cost,
      v_vat_rate,
      v_line_total
    );
  END LOOP;

  RETURN v_invoice_id;
END;
$function$;
ALTER FUNCTION public.save_invoice(jsonb, jsonb) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.save_invoice(jsonb, jsonb)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.save_invoice(jsonb, jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.save_profit_loss_record(p_record jsonb, p_cost_items jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_company_id uuid := public.my_company_id();
  v_record_id uuid;
  v_linked_invoice_id uuid;
  v_invoice_amount numeric(14, 2);
  v_invoice_date date;
  v_customer_name text;
  v_customer_trn text;
  v_invoice_number text;
  v_item jsonb;
  v_source_item_id uuid;
  v_label text;
  v_amount numeric(14, 2);
  v_line_number integer;
BEGIN
  IF auth.uid() IS NULL OR v_company_id IS NULL THEN
    RAISE EXCEPTION 'An approved company membership is required to manage Profit & Loss records.'
      USING ERRCODE = '42501';
  END IF;
  IF pg_catalog.jsonb_typeof(p_record) IS DISTINCT FROM 'object'
     OR pg_catalog.jsonb_typeof(p_cost_items) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'A record object and cost-items array are required.'
      USING ERRCODE = '22023';
  END IF;

  v_customer_name := pg_catalog.btrim(COALESCE(p_record ->> 'customer_name', ''));
  v_customer_trn := pg_catalog.btrim(COALESCE(p_record ->> 'customer_trn', ''));
  v_invoice_number := pg_catalog.btrim(COALESCE(p_record ->> 'invoice_number', ''));
  IF v_customer_name = '' OR v_invoice_number = ''
     OR COALESCE(p_record ->> 'invoice_date', '') = ''
     OR COALESCE(p_record ->> 'invoice_amount', '') = '' THEN
    RAISE EXCEPTION 'Customer, invoice number, invoice date, and invoice amount are required.'
      USING ERRCODE = '22023';
  END IF;

  v_invoice_date := (p_record ->> 'invoice_date')::date;
  v_invoice_amount := (p_record ->> 'invoice_amount')::numeric;
  IF v_invoice_amount < 0 OR v_invoice_amount::text IN ('NaN', 'Infinity', '-Infinity') THEN
    RAISE EXCEPTION 'Invoice amount must not be negative.' USING ERRCODE = '22023';
  END IF;
  v_linked_invoice_id := NULLIF(p_record ->> 'linked_invoice_id', '')::uuid;
  v_record_id := NULLIF(p_record ->> 'id', '')::uuid;

  IF v_linked_invoice_id IS NOT NULL THEN
    PERFORM 1
    FROM public.invoices AS i
    WHERE i.id = v_linked_invoice_id
      AND i.company_id = v_company_id
      AND i.status = 'finalized'
      AND i.deleted_at IS NULL
    FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'A linked invoice must be active and finalized in your company.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  IF v_record_id IS NULL THEN
    INSERT INTO public.profit_loss_records (
      customer_name, customer_trn, invoice_number, po_number,
      invoice_date, invoice_amount, linked_invoice_id
    )
    VALUES (
      v_customer_name, v_customer_trn, v_invoice_number,
      COALESCE(p_record ->> 'po_number', ''), v_invoice_date,
      v_invoice_amount, v_linked_invoice_id
    )
    RETURNING id INTO v_record_id;
  ELSE
    UPDATE public.profit_loss_records
    SET customer_name = v_customer_name,
        customer_trn = v_customer_trn,
        invoice_number = v_invoice_number,
        po_number = COALESCE(p_record ->> 'po_number', ''),
        invoice_date = v_invoice_date,
        invoice_amount = v_invoice_amount,
        linked_invoice_id = v_linked_invoice_id
    WHERE id = v_record_id AND company_id = v_company_id
    RETURNING id INTO v_record_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'The Profit & Loss record was not found in your company.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  DELETE FROM public.profit_loss_cost_items
  WHERE record_id = v_record_id
    AND source_invoice_item_id IS NULL;

  SELECT COALESCE(pg_catalog.max(c.line_number) + 1, 0)
  INTO v_line_number
  FROM public.profit_loss_cost_items AS c
  WHERE c.record_id = v_record_id;

  FOR v_item IN SELECT value FROM pg_catalog.jsonb_array_elements(p_cost_items)
  LOOP
    IF pg_catalog.jsonb_typeof(v_item) IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION 'Each cost item must be an object.' USING ERRCODE = '22023';
    END IF;

    v_source_item_id := NULLIF(v_item ->> 'source_invoice_item_id', '')::uuid;
    IF v_source_item_id IS NOT NULL AND EXISTS (
      SELECT 1
      FROM public.profit_loss_cost_items AS c
      WHERE c.record_id = v_record_id
        AND c.source_invoice_item_id = v_source_item_id
    ) THEN
      CONTINUE;
    END IF;

    v_label := NULLIF(pg_catalog.btrim(COALESCE(v_item ->> 'label', '')), '');
    v_label := COALESCE(v_label, pg_catalog.format('Cost %s', v_line_number + 1));
    v_amount := COALESCE(NULLIF(v_item ->> 'amount', '')::numeric, 0);
    IF v_amount < 0 OR v_amount::text IN ('NaN', 'Infinity', '-Infinity') THEN
      RAISE EXCEPTION 'Cost amounts must not be negative.' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.profit_loss_cost_items (
      record_id, label, amount, line_number
    )
    VALUES (v_record_id, v_label, v_amount, v_line_number);
    v_line_number := v_line_number + 1;
  END LOOP;

  IF v_linked_invoice_id IS NULL THEN
    UPDATE public.profit_loss_cost_items
    SET source_invoice_item_id = NULL
    WHERE record_id = v_record_id
      AND source_invoice_item_id IS NOT NULL;
  ELSE
    PERFORM public.refresh_invoice_financial_costs(v_linked_invoice_id);
  END IF;
  RETURN v_record_id;
END;
$function$;
ALTER FUNCTION public.save_profit_loss_record(jsonb, jsonb) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.save_profit_loss_record(jsonb, jsonb)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.save_profit_loss_record(jsonb, jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.delete_invoice(p_invoice_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_company_id uuid := public.my_company_id();
BEGIN
  IF auth.uid() IS NULL OR v_company_id IS NULL THEN
    RAISE EXCEPTION 'An approved company membership is required to delete invoices.'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.invoices
  SET deleted_at = pg_catalog.now(),
      updated_at = pg_catalog.now()
  WHERE id = p_invoice_id
    AND company_id = v_company_id
    AND deleted_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The invoice was not found in your company or is already deleted.'
      USING ERRCODE = '42501';
  END IF;
END;
$function$;
ALTER FUNCTION public.delete_invoice(uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.delete_invoice(uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.delete_invoice(uuid) TO authenticated;

DROP FUNCTION public.list_profit_loss_invoice_sources(integer, integer);
CREATE FUNCTION public.list_profit_loss_invoice_sources(
  p_limit integer DEFAULT 500,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  id uuid,
  customer_name text,
  customer_trn text,
  invoice_number text,
  po_number text,
  invoice_date date,
  invoice_amount numeric,
  linked_record_id uuid
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_company_id uuid := public.my_company_id();
BEGIN
  IF auth.uid() IS NULL OR v_company_id IS NULL THEN
    RAISE EXCEPTION 'An approved company membership is required to view invoice sources.'
      USING ERRCODE = '42501';
  END IF;
  IF p_limit IS NULL OR p_limit < 1 OR p_limit > 500
     OR p_offset IS NULL OR p_offset < 0 THEN
    RAISE EXCEPTION 'Invoice source pagination is invalid.' USING ERRCODE = '22023';
  END IF;

  RETURN QUERY
  SELECT i.id, i.customer_name, COALESCE(i.customer_trn, ''), i.invoice_number,
         COALESCE(i.po_reference, ''), i.invoice_date, i.subtotal, p.id
  FROM public.invoices AS i
  LEFT JOIN public.profit_loss_records AS p
    ON p.company_id = v_company_id AND p.linked_invoice_id = i.id
  WHERE i.company_id = v_company_id
    AND i.status = 'finalized'
    AND i.deleted_at IS NULL
  ORDER BY i.invoice_date DESC, i.invoice_number
  LIMIT p_limit OFFSET p_offset;
END;
$function$;
ALTER FUNCTION public.list_profit_loss_invoice_sources(integer, integer) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.list_profit_loss_invoice_sources(integer, integer)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.list_profit_loss_invoice_sources(integer, integer)
  TO authenticated;

REVOKE DELETE ON public.invoices FROM PUBLIC, anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
