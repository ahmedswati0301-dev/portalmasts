BEGIN;

DO $preflight$
DECLARE
  v_my_company oid := pg_catalog.to_regprocedure('public.my_company_id()')::oid;
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'Apply this migration as the Supabase postgres role.';
  END IF;
  IF pg_catalog.to_regclass('public.invoices') IS NULL
     OR pg_catalog.to_regclass('public.invoice_items') IS NULL
     OR pg_catalog.to_regclass('public.companies') IS NULL
     OR pg_catalog.to_regclass('public.document_studio_profiles') IS NULL
     OR pg_catalog.to_regclass('public.company_members') IS NULL THEN
    RAISE EXCEPTION 'The existing invoice and company authorization tables are required.';
  END IF;
  IF v_my_company IS NULL
     OR pg_catalog.pg_get_function_result(v_my_company) <> 'uuid'
     OR NOT (SELECT prosecdef FROM pg_catalog.pg_proc WHERE oid = v_my_company)
     OR pg_catalog.pg_get_userbyid(
          (SELECT proowner FROM pg_catalog.pg_proc WHERE oid = v_my_company)
        ) <> 'postgres'
     OR NOT EXISTS (
          SELECT 1
          FROM pg_catalog.pg_proc AS p
          CROSS JOIN LATERAL pg_catalog.unnest(p.proconfig) AS cfg(setting)
          WHERE p.oid = v_my_company
            AND pg_catalog.replace(cfg.setting, 'search_path=', '') IN ('', '""')
        ) THEN
    RAISE EXCEPTION
      'public.my_company_id() must be the approved-member SECURITY DEFINER helper owned by postgres with an empty search_path.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'invoices'
      AND column_name = 'id' AND data_type = 'uuid'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'invoices'
      AND column_name = 'owner_id' AND data_type = 'uuid'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'invoices'
      AND column_name = 'company_id' AND data_type = 'uuid'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'invoice_items'
      AND column_name = 'invoice_id' AND data_type = 'uuid'
  ) THEN
    RAISE EXCEPTION
      'Invoice schema mismatch: expected UUID invoice id, owner_id, company_id, and invoice_items.invoice_id.';
  END IF;
  IF EXISTS (
    SELECT expected.column_name
    FROM (VALUES
      ('invoice_number'), ('invoice_date'), ('due_date'), ('customer_name'),
      ('customer_address'), ('customer_trn'), ('customer_contact'), ('customer_phone'),
      ('customer_email'), ('po_reference'), ('reference'), ('payment_terms'), ('currency'),
      ('subtotal'), ('vat_rate'), ('vat_amount'), ('grand_total'), ('total_cost'),
      ('total_profit'), ('status'), ('notes'), ('updated_at')
    ) AS expected(column_name)
    EXCEPT
    SELECT column_name
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'invoices'
  ) OR EXISTS (
    SELECT expected.column_name
    FROM (VALUES
      ('id'), ('item_code'), ('description'), ('quantity'), ('uom'),
      ('unit_price'), ('unit_cost'), ('vat_rate'), ('line_total')
    ) AS expected(column_name)
    EXCEPT
    SELECT column_name
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'invoice_items'
  ) THEN
    RAISE EXCEPTION
      'Invoice schema mismatch: invoice or invoice-item columns differ from the application save contract.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint AS c
    WHERE c.contype = 'f'
      AND c.conrelid = 'public.invoice_items'::pg_catalog.regclass
      AND c.confrelid = 'public.invoices'::pg_catalog.regclass
  ) THEN
    RAISE EXCEPTION 'invoice_items must have a foreign key to invoices.';
  END IF;
END;
$preflight$;

CREATE TABLE IF NOT EXISTS public.profit_loss_records (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies (id) ON DELETE RESTRICT,
  linked_invoice_id uuid REFERENCES public.invoices (id) ON DELETE SET NULL,
  customer_name text NOT NULL CHECK (pg_catalog.length(pg_catalog.btrim(customer_name)) > 0),
  customer_trn text NOT NULL DEFAULT '',
  invoice_number text NOT NULL CHECK (pg_catalog.length(pg_catalog.btrim(invoice_number)) > 0),
  po_number text NOT NULL DEFAULT '',
  invoice_date date NOT NULL,
  invoice_amount numeric(14, 2) NOT NULL
    CHECK (
      invoice_amount >= 0
      AND invoice_amount::text NOT IN ('NaN', 'Infinity', '-Infinity')
    ),
  cost_subtotal numeric(15, 2) NOT NULL DEFAULT 0
    CHECK (cost_subtotal >= 0 AND cost_subtotal::text NOT IN ('NaN', 'Infinity', '-Infinity')),
  cost_vat numeric(15, 2) NOT NULL DEFAULT 0
    CHECK (cost_vat >= 0 AND cost_vat::text NOT IN ('NaN', 'Infinity', '-Infinity')),
  total_cost numeric(15, 2) NOT NULL DEFAULT 0
    CHECK (total_cost >= 0 AND total_cost::text NOT IN ('NaN', 'Infinity', '-Infinity')),
  profit_loss numeric(15, 2) NOT NULL DEFAULT 0
    CHECK (profit_loss::text NOT IN ('NaN', 'Infinity', '-Infinity')),
  margin_percentage numeric(20, 2) NOT NULL DEFAULT 0
    CHECK (margin_percentage::text NOT IN ('NaN', 'Infinity', '-Infinity')),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

ALTER TABLE public.profit_loss_records
  ADD COLUMN IF NOT EXISTS customer_trn text NOT NULL DEFAULT '';
UPDATE public.profit_loss_records SET customer_trn = '' WHERE customer_trn IS NULL;
ALTER TABLE public.profit_loss_records
  ALTER COLUMN customer_trn SET DEFAULT '',
  ALTER COLUMN customer_trn SET NOT NULL;

CREATE TABLE IF NOT EXISTS public.profit_loss_cost_items (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  record_id uuid NOT NULL REFERENCES public.profit_loss_records (id) ON DELETE CASCADE,
  label text NOT NULL CHECK (pg_catalog.length(pg_catalog.btrim(label)) > 0),
  amount numeric(14, 2) NOT NULL DEFAULT 0
    CHECK (amount >= 0 AND amount::text NOT IN ('NaN', 'Infinity', '-Infinity')),
  line_number integer NOT NULL CHECK (line_number >= 0),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT profit_loss_cost_items_record_line_key UNIQUE (record_id, line_number)
);

DO $profit_loss_foreign_keys$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conrelid = 'public.profit_loss_records'::pg_catalog.regclass
      AND conname = 'profit_loss_records_company_id_fkey'
  ) THEN
    ALTER TABLE public.profit_loss_records
      ADD CONSTRAINT profit_loss_records_company_id_fkey
      FOREIGN KEY (company_id) REFERENCES public.companies (id) ON DELETE RESTRICT;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conrelid = 'public.profit_loss_records'::pg_catalog.regclass
      AND conname = 'profit_loss_records_linked_invoice_id_fkey'
  ) THEN
    ALTER TABLE public.profit_loss_records
      ADD CONSTRAINT profit_loss_records_linked_invoice_id_fkey
      FOREIGN KEY (linked_invoice_id) REFERENCES public.invoices (id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conrelid = 'public.profit_loss_cost_items'::pg_catalog.regclass
      AND conname = 'profit_loss_cost_items_record_id_fkey'
  ) THEN
    ALTER TABLE public.profit_loss_cost_items
      ADD CONSTRAINT profit_loss_cost_items_record_id_fkey
      FOREIGN KEY (record_id) REFERENCES public.profit_loss_records (id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conrelid = 'public.profit_loss_cost_items'::pg_catalog.regclass
      AND conname = 'profit_loss_cost_items_record_line_key'
  ) THEN
    ALTER TABLE public.profit_loss_cost_items
      ADD CONSTRAINT profit_loss_cost_items_record_line_key
      UNIQUE (record_id, line_number);
  END IF;
END;
$profit_loss_foreign_keys$;

CREATE UNIQUE INDEX IF NOT EXISTS profit_loss_records_company_invoice_number_key
  ON public.profit_loss_records (company_id, pg_catalog.lower(pg_catalog.btrim(invoice_number)));
CREATE UNIQUE INDEX IF NOT EXISTS profit_loss_records_linked_invoice_unique_idx
  ON public.profit_loss_records (linked_invoice_id)
  WHERE linked_invoice_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS profit_loss_records_company_date_idx
  ON public.profit_loss_records (company_id, invoice_date DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS profit_loss_cost_items_record_idx
  ON public.profit_loss_cost_items (record_id, line_number);

DO $schema_check$
BEGIN
  IF EXISTS (
    SELECT required.column_name
    FROM (VALUES
      ('id'), ('company_id'), ('linked_invoice_id'), ('customer_name'), ('customer_trn'),
      ('invoice_number'), ('po_number'), ('invoice_date'), ('invoice_amount'),
      ('cost_subtotal'), ('cost_vat'), ('total_cost'), ('profit_loss'),
      ('margin_percentage'), ('created_at'), ('updated_at')
    ) AS required(column_name)
    EXCEPT
    SELECT column_name
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'profit_loss_records'
  ) OR EXISTS (
    SELECT required.column_name
    FROM (VALUES ('id'), ('record_id'), ('label'), ('amount'), ('line_number'), ('created_at'))
      AS required(column_name)
    EXCEPT
    SELECT column_name
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'profit_loss_cost_items'
  ) THEN
    RAISE EXCEPTION
      'Existing Profit & Loss tables do not match the application contract; inspect them before retrying.';
  END IF;
END;
$schema_check$;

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
  v_item jsonb;
BEGIN
  IF v_company_id IS NULL THEN
    RAISE EXCEPTION 'An approved company membership is required to manage invoices.'
      USING ERRCODE = '42501';
  END IF;
  IF p_invoice IS NULL OR pg_catalog.jsonb_typeof(p_invoice) <> 'object' THEN
    RAISE EXCEPTION 'p_invoice must be a JSON object.';
  END IF;
  IF p_items IS NULL OR pg_catalog.jsonb_typeof(p_items) <> 'array' THEN
    RAISE EXCEPTION 'p_items must be a JSON array.';
  END IF;

  v_invoice_id := NULLIF(p_invoice ->> 'id', '')::uuid;
  IF v_invoice_id IS NULL THEN
    v_invoice_id := pg_catalog.gen_random_uuid();
  END IF;

  SELECT i.company_id INTO v_existing_company_id
  FROM public.invoices AS i
  WHERE i.id = v_invoice_id;
  IF v_existing_company_id IS NOT NULL AND v_existing_company_id <> v_company_id THEN
    RAISE EXCEPTION 'Invoices cannot be changed across companies.' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.invoices (
    id, owner_id, company_id, invoice_number, invoice_date, due_date,
    customer_name, customer_address, customer_trn, customer_contact,
    customer_phone, customer_email, po_reference, reference, payment_terms,
    currency, subtotal, vat_rate, vat_amount, grand_total, total_cost,
    total_profit, status, notes
  )
  VALUES (
    v_invoice_id,
    auth.uid(),
    v_company_id,
    pg_catalog.btrim(p_invoice ->> 'invoice_number'),
    (p_invoice ->> 'invoice_date')::date,
    NULLIF(p_invoice ->> 'due_date', '')::date,
    p_invoice ->> 'customer_name',
    p_invoice ->> 'customer_address',
    NULLIF(p_invoice ->> 'customer_trn', ''),
    NULLIF(p_invoice ->> 'customer_contact', ''),
    NULLIF(p_invoice ->> 'customer_phone', ''),
    NULLIF(p_invoice ->> 'customer_email', ''),
    NULLIF(p_invoice ->> 'po_reference', ''),
    NULLIF(p_invoice ->> 'reference', ''),
    NULLIF(p_invoice ->> 'payment_terms', ''),
    COALESCE(NULLIF(p_invoice ->> 'currency', ''), 'AED'),
    (p_invoice ->> 'subtotal')::numeric,
    COALESCE((p_invoice ->> 'vat_rate')::numeric, 0),
    (p_invoice ->> 'vat_amount')::numeric,
    (p_invoice ->> 'grand_total')::numeric,
    COALESCE((p_invoice ->> 'total_cost')::numeric, 0),
    (p_invoice ->> 'total_profit')::numeric,
    COALESCE(NULLIF(p_invoice ->> 'status', ''), 'finalized'),
    NULLIF(p_invoice ->> 'notes', '')
  )
  ON CONFLICT (id) DO UPDATE SET
    owner_id = auth.uid(),
    company_id = v_company_id,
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
    updated_at = pg_catalog.now();

  DELETE FROM public.invoice_items WHERE invoice_id = v_invoice_id;
  FOR v_item IN SELECT pg_catalog.jsonb_array_elements(p_items)
  LOOP
    INSERT INTO public.invoice_items (
      id, invoice_id, item_code, description, quantity, uom,
      unit_price, unit_cost, vat_rate, line_total
    )
    VALUES (
      COALESCE(NULLIF(v_item ->> 'id', '')::uuid, pg_catalog.gen_random_uuid()),
      v_invoice_id,
      NULLIF(v_item ->> 'item_code', ''),
      v_item ->> 'description',
      (v_item ->> 'quantity')::numeric,
      COALESCE(NULLIF(v_item ->> 'uom', ''), 'ea'),
      (v_item ->> 'unit_price')::numeric,
      NULLIF(v_item ->> 'unit_cost', '')::numeric,
      COALESCE((v_item ->> 'vat_rate')::numeric, 0),
      (v_item ->> 'line_total')::numeric
    );
  END LOOP;
  RETURN v_invoice_id;
END;
$function$;
ALTER FUNCTION public.save_invoice(jsonb, jsonb) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.save_invoice(jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_invoice(jsonb, jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.guard_profit_loss_record()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_company_id uuid;
  v_invoice record;
BEGIN
  v_company_id := public.my_company_id();
  IF auth.uid() IS NULL OR v_company_id IS NULL THEN
    RAISE EXCEPTION 'An approved company membership is required to manage Profit & Loss records.'
      USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.company_id <> v_company_id THEN
      RAISE EXCEPTION 'Profit & Loss records cannot be moved to another company.'
        USING ERRCODE = '42501';
    END IF;
    NEW.company_id := OLD.company_id;
    NEW.created_at := OLD.created_at;
  ELSE
    NEW.company_id := v_company_id;
    NEW.created_at := pg_catalog.now();
  END IF;
  NEW.customer_name := pg_catalog.btrim(NEW.customer_name);
  NEW.customer_trn := pg_catalog.btrim(COALESCE(NEW.customer_trn, ''));
  NEW.invoice_number := pg_catalog.btrim(NEW.invoice_number);
  NEW.po_number := pg_catalog.btrim(COALESCE(NEW.po_number, ''));
  NEW.updated_at := pg_catalog.now();

  IF NEW.linked_invoice_id IS NOT NULL THEN
    SELECT i.company_id, i.customer_name, i.customer_trn, i.invoice_number,
           i.po_reference, i.invoice_date, i.subtotal, i.status
    INTO v_invoice
    FROM public.invoices AS i
    WHERE i.id = NEW.linked_invoice_id;
    IF NOT FOUND
       OR v_invoice.company_id <> v_company_id
       OR v_invoice.status <> 'finalized' THEN
      RAISE EXCEPTION 'The linked invoice must be a finalized invoice in your approved company.'
        USING ERRCODE = '42501';
    END IF;
    NEW.customer_name := v_invoice.customer_name;
    NEW.customer_trn := COALESCE(v_invoice.customer_trn, '');
    NEW.invoice_number := v_invoice.invoice_number;
    NEW.po_number := COALESCE(v_invoice.po_reference, '');
    NEW.invoice_date := v_invoice.invoice_date;
    NEW.invoice_amount := v_invoice.subtotal;
  END IF;
  RETURN NEW;
END;
$function$;
ALTER FUNCTION public.guard_profit_loss_record() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.guard_profit_loss_record()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.recalculate_profit_loss_record(p_record_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_subtotal numeric(15, 2);
  v_vat numeric(15, 2);
  v_total numeric(15, 2);
BEGIN
  SELECT COALESCE(pg_catalog.round(pg_catalog.sum(c.amount), 2), 0)
  INTO v_subtotal
  FROM public.profit_loss_cost_items AS c
  WHERE c.record_id = p_record_id;
  v_vat := pg_catalog.round(v_subtotal * 0.05, 2);
  v_total := pg_catalog.round(v_subtotal + v_vat, 2);
  UPDATE public.profit_loss_records AS r
  SET cost_subtotal = v_subtotal,
      cost_vat = v_vat,
      total_cost = v_total,
      profit_loss = pg_catalog.round(r.invoice_amount - v_total, 2),
      margin_percentage = CASE
        WHEN r.invoice_amount = 0 THEN 0
        ELSE pg_catalog.round(((r.invoice_amount - v_total) / r.invoice_amount) * 100, 2)
      END
  WHERE r.id = p_record_id;
END;
$function$;
ALTER FUNCTION public.recalculate_profit_loss_record(uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.recalculate_profit_loss_record(uuid)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.recalculate_profit_loss_after_cost_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM public.recalculate_profit_loss_record(OLD.record_id);
    RETURN OLD;
  END IF;
  PERFORM public.recalculate_profit_loss_record(NEW.record_id);
  IF TG_OP = 'UPDATE' AND OLD.record_id <> NEW.record_id THEN
    PERFORM public.recalculate_profit_loss_record(OLD.record_id);
  END IF;
  RETURN NEW;
END;
$function$;
ALTER FUNCTION public.recalculate_profit_loss_after_cost_change() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.recalculate_profit_loss_after_cost_change()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.recalculate_profit_loss_after_record_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  PERFORM public.recalculate_profit_loss_record(NEW.id);
  RETURN NEW;
END;
$function$;
ALTER FUNCTION public.recalculate_profit_loss_after_record_change() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.recalculate_profit_loss_after_record_change()
  FROM PUBLIC, anon, authenticated, service_role;

DROP TRIGGER IF EXISTS profit_loss_records_guard ON public.profit_loss_records;
CREATE TRIGGER profit_loss_records_guard
BEFORE INSERT OR UPDATE ON public.profit_loss_records
FOR EACH ROW EXECUTE FUNCTION public.guard_profit_loss_record();
DROP TRIGGER IF EXISTS profit_loss_records_recalculate_insert ON public.profit_loss_records;
CREATE TRIGGER profit_loss_records_recalculate_insert
AFTER INSERT ON public.profit_loss_records
FOR EACH ROW EXECUTE FUNCTION public.recalculate_profit_loss_after_record_change();
DROP TRIGGER IF EXISTS profit_loss_records_recalculate_invoice_amount ON public.profit_loss_records;
CREATE TRIGGER profit_loss_records_recalculate_invoice_amount
AFTER UPDATE OF invoice_amount ON public.profit_loss_records
FOR EACH ROW EXECUTE FUNCTION public.recalculate_profit_loss_after_record_change();
DROP TRIGGER IF EXISTS profit_loss_cost_items_recalculate ON public.profit_loss_cost_items;
CREATE TRIGGER profit_loss_cost_items_recalculate
AFTER INSERT OR UPDATE OR DELETE ON public.profit_loss_cost_items
FOR EACH ROW EXECUTE FUNCTION public.recalculate_profit_loss_after_cost_change();

CREATE OR REPLACE FUNCTION public.save_profit_loss_record(p_record jsonb, p_cost_items jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_company_id uuid;
  v_record_id uuid;
  v_linked_invoice_id uuid;
  v_invoice_amount numeric(14, 2);
  v_invoice_date date;
  v_customer_name text;
  v_customer_trn text;
  v_invoice_number text;
  v_item jsonb;
  v_label text;
  v_amount numeric(14, 2);
  v_line_number integer := 0;
BEGIN
  v_company_id := public.my_company_id();
  IF auth.uid() IS NULL OR v_company_id IS NULL THEN
    RAISE EXCEPTION 'An approved company membership is required to manage Profit & Loss records.'
      USING ERRCODE = '42501';
  END IF;
  IF pg_catalog.jsonb_typeof(p_record) IS DISTINCT FROM 'object'
     OR pg_catalog.jsonb_typeof(p_cost_items) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'A record object and cost-items array are required.' USING ERRCODE = '22023';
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

  DELETE FROM public.profit_loss_cost_items WHERE record_id = v_record_id;
  FOR v_item IN SELECT value FROM pg_catalog.jsonb_array_elements(p_cost_items)
  LOOP
    IF pg_catalog.jsonb_typeof(v_item) IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION 'Each cost item must be an object.' USING ERRCODE = '22023';
    END IF;
    v_label := NULLIF(pg_catalog.btrim(COALESCE(v_item ->> 'label', '')), '');
    v_label := COALESCE(v_label, pg_catalog.format('Cost %s', v_line_number + 1));
    v_amount := COALESCE(NULLIF(v_item ->> 'amount', '')::numeric, 0);
    IF v_amount < 0 OR v_amount::text IN ('NaN', 'Infinity', '-Infinity') THEN
      RAISE EXCEPTION 'Cost amounts must not be negative.' USING ERRCODE = '22023';
    END IF;
    INSERT INTO public.profit_loss_cost_items (record_id, label, amount, line_number)
    VALUES (v_record_id, v_label, v_amount, v_line_number);
    v_line_number := v_line_number + 1;
  END LOOP;
  RETURN v_record_id;
END;
$function$;
ALTER FUNCTION public.save_profit_loss_record(jsonb, jsonb) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.save_profit_loss_record(jsonb, jsonb)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.save_profit_loss_record(jsonb, jsonb) TO authenticated;

DROP FUNCTION IF EXISTS public.list_profit_loss_invoice_sources(integer, integer);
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
  IF p_limit IS NULL OR p_limit < 1 OR p_limit > 500 OR p_offset IS NULL OR p_offset < 0 THEN
    RAISE EXCEPTION 'Invoice source pagination is invalid.' USING ERRCODE = '22023';
  END IF;
  RETURN QUERY
  SELECT i.id, i.customer_name, COALESCE(i.customer_trn, ''), i.invoice_number,
         COALESCE(i.po_reference, ''), i.invoice_date, i.subtotal, p.id
  FROM public.invoices AS i
  LEFT JOIN public.profit_loss_records AS p
    ON p.company_id = v_company_id AND p.linked_invoice_id = i.id
  WHERE i.company_id = v_company_id AND i.status = 'finalized'
  ORDER BY i.invoice_date DESC, i.invoice_number
  LIMIT p_limit OFFSET p_offset;
END;
$function$;
ALTER FUNCTION public.list_profit_loss_invoice_sources(integer, integer) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.list_profit_loss_invoice_sources(integer, integer)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.list_profit_loss_invoice_sources(integer, integer)
  TO authenticated;

ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profit_loss_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profit_loss_cost_items ENABLE ROW LEVEL SECURITY;

DO $replace_finance_policies$
DECLARE
  v_policy record;
BEGIN
  FOR v_policy IN
    SELECT schemaname, tablename, policyname
    FROM pg_catalog.pg_policies
    WHERE schemaname = 'public'
      AND tablename IN (
        'invoices', 'invoice_items', 'profit_loss_records', 'profit_loss_cost_items'
      )
  LOOP
    EXECUTE pg_catalog.format(
      'DROP POLICY %I ON %I.%I',
      v_policy.policyname, v_policy.schemaname, v_policy.tablename
    );
  END LOOP;
END;
$replace_finance_policies$;

CREATE POLICY invoices_company_select ON public.invoices
FOR SELECT TO authenticated USING (company_id = public.my_company_id());
CREATE POLICY invoices_company_insert ON public.invoices
FOR INSERT TO authenticated WITH CHECK (company_id = public.my_company_id());
CREATE POLICY invoices_company_update ON public.invoices
FOR UPDATE TO authenticated
USING (company_id = public.my_company_id())
WITH CHECK (company_id = public.my_company_id());
CREATE POLICY invoices_company_delete ON public.invoices
FOR DELETE TO authenticated USING (company_id = public.my_company_id());

CREATE POLICY invoice_items_company_select ON public.invoice_items
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.invoices AS i
    WHERE i.id = invoice_items.invoice_id AND i.company_id = public.my_company_id()
  )
);
CREATE POLICY invoice_items_company_insert ON public.invoice_items
FOR INSERT TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.invoices AS i
    WHERE i.id = invoice_items.invoice_id AND i.company_id = public.my_company_id()
  )
);
CREATE POLICY invoice_items_company_update ON public.invoice_items
FOR UPDATE TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.invoices AS i
    WHERE i.id = invoice_items.invoice_id AND i.company_id = public.my_company_id()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.invoices AS i
    WHERE i.id = invoice_items.invoice_id AND i.company_id = public.my_company_id()
  )
);
CREATE POLICY invoice_items_company_delete ON public.invoice_items
FOR DELETE TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.invoices AS i
    WHERE i.id = invoice_items.invoice_id AND i.company_id = public.my_company_id()
  )
);

CREATE POLICY profit_loss_records_company_select ON public.profit_loss_records
FOR SELECT TO authenticated USING (company_id = public.my_company_id());
CREATE POLICY profit_loss_records_company_insert ON public.profit_loss_records
FOR INSERT TO authenticated WITH CHECK (company_id = public.my_company_id());
CREATE POLICY profit_loss_records_company_update ON public.profit_loss_records
FOR UPDATE TO authenticated
USING (company_id = public.my_company_id())
WITH CHECK (company_id = public.my_company_id());
CREATE POLICY profit_loss_records_company_delete ON public.profit_loss_records
FOR DELETE TO authenticated USING (company_id = public.my_company_id());

CREATE POLICY profit_loss_cost_items_company_select ON public.profit_loss_cost_items
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profit_loss_records AS r
    WHERE r.id = profit_loss_cost_items.record_id
      AND r.company_id = public.my_company_id()
  )
);
CREATE POLICY profit_loss_cost_items_company_insert ON public.profit_loss_cost_items
FOR INSERT TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.profit_loss_records AS r
    WHERE r.id = profit_loss_cost_items.record_id
      AND r.company_id = public.my_company_id()
  )
);
CREATE POLICY profit_loss_cost_items_company_delete ON public.profit_loss_cost_items
FOR DELETE TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profit_loss_records AS r
    WHERE r.id = profit_loss_cost_items.record_id
      AND r.company_id = public.my_company_id()
  )
);

REVOKE ALL ON public.invoices, public.invoice_items FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.invoices TO authenticated;
GRANT SELECT ON public.invoice_items TO authenticated;

REVOKE ALL ON public.profit_loss_records, public.profit_loss_cost_items
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, DELETE ON public.profit_loss_records TO authenticated;
GRANT INSERT (
  linked_invoice_id, customer_name, customer_trn, invoice_number,
  po_number, invoice_date, invoice_amount
) ON public.profit_loss_records TO authenticated;
GRANT UPDATE (
  linked_invoice_id, customer_name, customer_trn, invoice_number,
  po_number, invoice_date, invoice_amount
) ON public.profit_loss_records TO authenticated;
GRANT SELECT, DELETE ON public.profit_loss_cost_items TO authenticated;
GRANT INSERT (record_id, label, amount, line_number)
  ON public.profit_loss_cost_items TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
