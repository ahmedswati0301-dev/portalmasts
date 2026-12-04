BEGIN;

DO $migration_preflight$
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION
      'Apply this migration as the Supabase postgres role so security-definer functions have the expected owner.';
  END IF;
  IF pg_catalog.to_regclass('public.invoices') IS NULL
     OR pg_catalog.to_regclass('public.companies') IS NULL
     OR pg_catalog.to_regclass('public.company_members') IS NULL
     OR pg_catalog.to_regclass('public.document_studio_profiles') IS NULL THEN
    RAISE EXCEPTION
      'The standalone company authorization and invoice tables must exist before Profit & Loss records can be added.';
  END IF;
  IF pg_catalog.to_regprocedure('public.my_company_id()') IS NULL THEN
    RAISE EXCEPTION
      'Expected public.my_company_id(); apply and review the company authorization migration first.';
  END IF;
  IF pg_catalog.pg_get_function_result('public.my_company_id()'::pg_catalog.regprocedure) <> 'uuid' THEN
    RAISE EXCEPTION 'public.my_company_id() must return uuid.';
  END IF;
  IF pg_catalog.to_regclass('public.profit_loss_records') IS NOT NULL
     OR pg_catalog.to_regclass('public.profit_loss_cost_items') IS NOT NULL THEN
    RAISE EXCEPTION
      'A Profit & Loss table already exists. Inspect its schema and data before applying this migration.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'invoices'
      AND column_name = 'company_id' AND data_type = 'uuid'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'invoices'
      AND column_name = 'invoice_number'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'invoices'
      AND column_name = 'customer_name'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'invoices'
      AND column_name = 'po_reference'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'invoices'
      AND column_name = 'invoice_date'
      AND data_type = 'date'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'invoices'
      AND column_name = 'subtotal' AND data_type = 'numeric'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'invoices'
      AND column_name = 'status'
  ) THEN
    RAISE EXCEPTION
      'The existing invoice table is missing a required company, customer, date, amount, PO, or status column.';
  END IF;
  IF NOT (
    SELECT relrowsecurity FROM pg_catalog.pg_class
    WHERE oid = 'public.invoices'::pg_catalog.regclass
  ) THEN
    RAISE EXCEPTION 'RLS must already be enabled on public.invoices.';
  END IF;
END;
$migration_preflight$;

CREATE TABLE public.profit_loss_records (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies (id) ON DELETE RESTRICT,
  linked_invoice_id uuid REFERENCES public.invoices (id) ON DELETE SET NULL,
  customer_name text NOT NULL CHECK (pg_catalog.length(pg_catalog.btrim(customer_name)) > 0),
  invoice_number text NOT NULL CHECK (pg_catalog.length(pg_catalog.btrim(invoice_number)) > 0),
  po_number text NOT NULL DEFAULT '',
  invoice_date date NOT NULL,
  invoice_amount numeric(14, 2) NOT NULL
    CHECK (
      invoice_amount >= 0
      AND invoice_amount::text NOT IN ('NaN', 'Infinity', '-Infinity')
    ),
  cost_subtotal numeric(15, 2) NOT NULL DEFAULT 0 CHECK (cost_subtotal >= 0),
  cost_vat numeric(15, 2) NOT NULL DEFAULT 0 CHECK (cost_vat >= 0),
  total_cost numeric(15, 2) NOT NULL DEFAULT 0 CHECK (total_cost >= 0),
  profit_loss numeric(15, 2) NOT NULL DEFAULT 0,
  margin_percentage numeric(20, 2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE UNIQUE INDEX profit_loss_records_company_invoice_number_key
  ON public.profit_loss_records (company_id, pg_catalog.lower(pg_catalog.btrim(invoice_number)));
CREATE UNIQUE INDEX profit_loss_records_company_linked_invoice_key
  ON public.profit_loss_records (company_id, linked_invoice_id)
  WHERE linked_invoice_id IS NOT NULL;
CREATE INDEX profit_loss_records_company_date_idx
  ON public.profit_loss_records (company_id, invoice_date DESC, created_at DESC);

CREATE TABLE public.profit_loss_cost_items (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  record_id uuid NOT NULL REFERENCES public.profit_loss_records (id) ON DELETE CASCADE,
  label text NOT NULL CHECK (pg_catalog.length(pg_catalog.btrim(label)) > 0),
  amount numeric(14, 2) NOT NULL DEFAULT 0
    CHECK (amount >= 0 AND amount::text NOT IN ('NaN', 'Infinity', '-Infinity')),
  line_number integer NOT NULL CHECK (line_number >= 0),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT profit_loss_cost_items_record_line_key UNIQUE (record_id, line_number)
);
CREATE INDEX profit_loss_cost_items_record_idx
  ON public.profit_loss_cost_items (record_id, line_number);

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
  NEW.invoice_number := pg_catalog.btrim(NEW.invoice_number);
  NEW.po_number := pg_catalog.btrim(COALESCE(NEW.po_number, ''));
  NEW.updated_at := pg_catalog.now();

  IF NEW.linked_invoice_id IS NOT NULL THEN
    SELECT
      i.company_id,
      i.customer_name,
      i.invoice_number,
      i.po_reference,
      i.invoice_date,
      i.subtotal,
      i.status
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
    NEW.invoice_number := v_invoice.invoice_number;
    NEW.po_number := COALESCE(v_invoice.po_reference, '');
    NEW.invoice_date := v_invoice.invoice_date;
    NEW.invoice_amount := v_invoice.subtotal;
  END IF;

  RETURN NEW;
END;
$function$;
ALTER FUNCTION public.guard_profit_loss_record() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.guard_profit_loss_record() FROM PUBLIC, anon, authenticated, service_role;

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

CREATE TRIGGER profit_loss_records_guard
BEFORE INSERT OR UPDATE ON public.profit_loss_records
FOR EACH ROW EXECUTE FUNCTION public.guard_profit_loss_record();
CREATE TRIGGER profit_loss_records_recalculate_insert
AFTER INSERT ON public.profit_loss_records
FOR EACH ROW EXECUTE FUNCTION public.recalculate_profit_loss_after_record_change();
CREATE TRIGGER profit_loss_records_recalculate_invoice_amount
AFTER UPDATE OF invoice_amount ON public.profit_loss_records
FOR EACH ROW EXECUTE FUNCTION public.recalculate_profit_loss_after_record_change();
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
    RAISE EXCEPTION 'A record object and cost-items array are required.'
      USING ERRCODE = '22023';
  END IF;

  v_customer_name := pg_catalog.btrim(COALESCE(p_record ->> 'customer_name', ''));
  v_invoice_number := pg_catalog.btrim(COALESCE(p_record ->> 'invoice_number', ''));
  IF v_customer_name = '' OR v_invoice_number = ''
     OR COALESCE(p_record ->> 'invoice_date', '') = ''
     OR COALESCE(p_record ->> 'invoice_amount', '') = '' THEN
    RAISE EXCEPTION 'Customer, invoice number, invoice date, and invoice amount are required.'
      USING ERRCODE = '22023';
  END IF;
  v_invoice_date := (p_record ->> 'invoice_date')::date;
  v_invoice_amount := (p_record ->> 'invoice_amount')::numeric;
  IF v_invoice_amount < 0
     OR v_invoice_amount::text IN ('NaN', 'Infinity', '-Infinity') THEN
    RAISE EXCEPTION 'Invoice amount must not be negative.' USING ERRCODE = '22023';
  END IF;
  v_linked_invoice_id := NULLIF(p_record ->> 'linked_invoice_id', '')::uuid;
  v_record_id := NULLIF(p_record ->> 'id', '')::uuid;

  IF v_record_id IS NULL THEN
    INSERT INTO public.profit_loss_records (
      customer_name,
      invoice_number,
      po_number,
      invoice_date,
      invoice_amount,
      linked_invoice_id
    )
    VALUES (
      v_customer_name,
      v_invoice_number,
      COALESCE(p_record ->> 'po_number', ''),
      v_invoice_date,
      v_invoice_amount,
      v_linked_invoice_id
    )
    RETURNING id INTO v_record_id;
  ELSE
    UPDATE public.profit_loss_records
    SET customer_name = v_customer_name,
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

CREATE OR REPLACE FUNCTION public.list_profit_loss_invoice_sources(
  p_limit integer DEFAULT 500,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  id uuid,
  customer_name text,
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
  SELECT
    i.id,
    i.customer_name,
    i.invoice_number,
    COALESCE(i.po_reference, ''),
    i.invoice_date,
    i.subtotal,
    p.id
  FROM public.invoices AS i
  LEFT JOIN public.profit_loss_records AS p
    ON p.company_id = v_company_id AND p.linked_invoice_id = i.id
  WHERE i.company_id = v_company_id
    AND i.status = 'finalized'
  ORDER BY i.invoice_date DESC, i.invoice_number
  LIMIT p_limit
  OFFSET p_offset;
END;
$function$;
ALTER FUNCTION public.list_profit_loss_invoice_sources(integer, integer) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.list_profit_loss_invoice_sources(integer, integer)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.list_profit_loss_invoice_sources(integer, integer) TO authenticated;

ALTER TABLE public.profit_loss_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profit_loss_cost_items ENABLE ROW LEVEL SECURITY;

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

REVOKE ALL ON public.profit_loss_records, public.profit_loss_cost_items
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, DELETE ON public.profit_loss_records TO authenticated;
GRANT INSERT (
  linked_invoice_id,
  customer_name,
  invoice_number,
  po_number,
  invoice_date,
  invoice_amount
) ON public.profit_loss_records TO authenticated;
GRANT UPDATE (
  linked_invoice_id,
  customer_name,
  invoice_number,
  po_number,
  invoice_date,
  invoice_amount
) ON public.profit_loss_records TO authenticated;
GRANT SELECT, DELETE ON public.profit_loss_cost_items TO authenticated;
GRANT INSERT (record_id, label, amount, line_number)
  ON public.profit_loss_cost_items TO authenticated;

DO $verify_security_definers$
DECLARE
  v_invalid_function text;
BEGIN
  WITH expected(signature) AS (
    VALUES
      ('public.guard_profit_loss_record()'),
      ('public.recalculate_profit_loss_record(uuid)'),
      ('public.recalculate_profit_loss_after_cost_change()'),
      ('public.recalculate_profit_loss_after_record_change()'),
      ('public.list_profit_loss_invoice_sources(integer,integer)')
  )
  SELECT e.signature INTO v_invalid_function
  FROM expected AS e
  JOIN pg_catalog.pg_proc AS p
    ON p.oid = pg_catalog.to_regprocedure(e.signature)::oid
  WHERE NOT p.prosecdef
     OR pg_catalog.pg_get_userbyid(p.proowner) <> 'postgres'
     OR NOT EXISTS (
       SELECT 1
       FROM pg_catalog.unnest(p.proconfig) AS cfg(setting)
       WHERE pg_catalog.replace(cfg.setting, 'search_path=', '') IN ('', '""')
     )
  LIMIT 1;

  IF v_invalid_function IS NOT NULL THEN
    RAISE EXCEPTION
      'SECURITY DEFINER function % must be owned by postgres and have an empty search_path.',
      v_invalid_function;
  END IF;
END;
$verify_security_definers$;

NOTIFY pgrst, 'reload schema';
COMMIT;
