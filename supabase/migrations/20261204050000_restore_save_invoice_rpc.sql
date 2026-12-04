BEGIN;

DO $preflight$
DECLARE
  v_companies oid := pg_catalog.to_regclass('public.companies')::oid;
  v_invoices oid := pg_catalog.to_regclass('public.invoices')::oid;
  v_invoice_items oid := pg_catalog.to_regclass('public.invoice_items')::oid;
  v_my_company oid := pg_catalog.to_regprocedure('public.my_company_id()')::oid;
  v_save_invoice oid := pg_catalog.to_regprocedure('public.save_invoice(jsonb,jsonb)')::oid;
  v_helper_definition text;
  v_missing_columns text;
  v_missing_policies text;
  v_invoice_id_attnum smallint;
  v_invoice_company_id_attnum smallint;
  v_company_id_attnum smallint;
  v_item_id_attnum smallint;
  v_item_invoice_id_attnum smallint;
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION
      'Apply this migration as the Supabase postgres role.';
  END IF;

  IF v_companies IS NULL OR v_invoices IS NULL OR v_invoice_items IS NULL THEN
    RAISE EXCEPTION
      'Expected public.companies, public.invoices, and public.invoice_items to exist.';
  END IF;

  IF v_my_company IS NULL
     OR pg_catalog.pg_get_function_result(v_my_company) <> 'uuid'
     OR NOT (
       SELECT p.prosecdef
       FROM pg_catalog.pg_proc AS p
       WHERE p.oid = v_my_company
     )
     OR pg_catalog.pg_get_userbyid(
       (SELECT p.proowner FROM pg_catalog.pg_proc AS p WHERE p.oid = v_my_company)
     ) <> 'postgres'
     OR NOT EXISTS (
       SELECT 1
       FROM pg_catalog.pg_proc AS p
       CROSS JOIN LATERAL pg_catalog.unnest(p.proconfig) AS cfg(setting)
       WHERE p.oid = v_my_company
         AND pg_catalog.replace(cfg.setting, 'search_path=', '') IN ('', '""')
     ) THEN
    RAISE EXCEPTION
      'public.my_company_id() must be a postgres-owned SECURITY DEFINER function returning uuid with an empty search_path.';
  END IF;

  v_helper_definition := pg_catalog.lower(pg_catalog.pg_get_functiondef(v_my_company));
  IF pg_catalog.strpos(v_helper_definition, 'company_members') = 0
     OR pg_catalog.strpos(v_helper_definition, 'profiles') = 0
     OR pg_catalog.strpos(v_helper_definition, 'auth.uid()') = 0
     OR pg_catalog.strpos(v_helper_definition, 'approval_status') = 0
     OR pg_catalog.strpos(v_helper_definition, 'approved') = 0 THEN
    RAISE EXCEPTION
      'public.my_company_id() does not match the approved-company-membership contract.';
  END IF;

  IF NOT (
    SELECT relrowsecurity
    FROM pg_catalog.pg_class
    WHERE oid = v_invoices
  ) OR NOT (
    SELECT relrowsecurity
    FROM pg_catalog.pg_class
    WHERE oid = v_invoice_items
  ) THEN
    RAISE EXCEPTION
      'RLS must remain enabled on public.invoices and public.invoice_items.';
  END IF;

  WITH expected(table_name, column_name) AS (
    VALUES
      ('invoices', 'id'),
      ('invoices', 'company_id'),
      ('invoices', 'invoice_date'),
      ('invoices', 'due_date'),
      ('invoices', 'customer_name'),
      ('invoices', 'customer_address'),
      ('invoices', 'customer_trn'),
      ('invoices', 'customer_contact'),
      ('invoices', 'customer_email'),
      ('invoices', 'po_reference'),
      ('invoices', 'vat_amount'),
      ('invoices', 'grand_total'),
      ('invoices', 'total_cost'),
      ('invoices', 'total_profit'),
      ('invoices', 'status'),
      ('invoices', 'notes'),
      ('invoices', 'created_at'),
      ('invoices', 'updated_at'),
      ('invoice_items', 'id'),
      ('invoice_items', 'invoice_id'),
      ('invoice_items', 'item_code'),
      ('invoice_items', 'description'),
      ('invoice_items', 'quantity'),
      ('invoice_items', 'uom'),
      ('invoice_items', 'unit_price'),
      ('invoice_items', 'unit_cost')
  )
  SELECT pg_catalog.string_agg(
           pg_catalog.format('%I.%I', expected.table_name, expected.column_name),
           ', ' ORDER BY expected.table_name, expected.column_name
         )
  INTO v_missing_columns
  FROM expected
  WHERE NOT EXISTS (
    SELECT 1
    FROM information_schema.columns AS col
    WHERE col.table_schema = 'public'
      AND col.table_name = expected.table_name
      AND col.column_name = expected.column_name
  );

  IF v_missing_columns IS NOT NULL THEN
    RAISE EXCEPTION
      'Invoice RPC schema preflight failed; missing expected columns: %.',
      v_missing_columns;
  END IF;

  IF EXISTS (
    SELECT expected.table_name, expected.column_name
    FROM (VALUES
      ('invoices', 'id'),
      ('invoices', 'company_id'),
      ('invoice_items', 'id'),
      ('invoice_items', 'invoice_id')
    ) AS expected(table_name, column_name)
    EXCEPT
    SELECT col.table_name, col.column_name
    FROM information_schema.columns AS col
    WHERE col.table_schema = 'public'
      AND col.data_type = 'uuid'
  ) THEN
    RAISE EXCEPTION
      'Invoice RPC schema preflight failed; expected UUID invoice, company, and item identifiers.';
  END IF;

  SELECT a.attnum
  INTO v_invoice_id_attnum
  FROM pg_catalog.pg_attribute AS a
  WHERE a.attrelid = v_invoices
    AND a.attname = 'id'
    AND a.attnum > 0
    AND NOT a.attisdropped;

  SELECT a.attnum
  INTO v_invoice_company_id_attnum
  FROM pg_catalog.pg_attribute AS a
  WHERE a.attrelid = v_invoices
    AND a.attname = 'company_id'
    AND a.attnum > 0
    AND NOT a.attisdropped;

  SELECT a.attnum
  INTO v_company_id_attnum
  FROM pg_catalog.pg_attribute AS a
  WHERE a.attrelid = v_companies
    AND a.attname = 'id'
    AND a.attnum > 0
    AND NOT a.attisdropped;

  SELECT a.attnum
  INTO v_item_id_attnum
  FROM pg_catalog.pg_attribute AS a
  WHERE a.attrelid = v_invoice_items
    AND a.attname = 'id'
    AND a.attnum > 0
    AND NOT a.attisdropped;

  SELECT a.attnum
  INTO v_item_invoice_id_attnum
  FROM pg_catalog.pg_attribute AS a
  WHERE a.attrelid = v_invoice_items
    AND a.attname = 'invoice_id'
    AND a.attnum > 0
    AND NOT a.attisdropped;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_constraint AS c
    WHERE c.conrelid = v_invoices
      AND c.contype = 'p'
      AND c.conkey = ARRAY[v_invoice_id_attnum]::smallint[]
  ) THEN
    RAISE EXCEPTION
      'public.invoices.id must be the single-column primary key for the existing upsert behavior.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_constraint AS c
    WHERE c.conrelid = v_invoice_items
      AND c.contype = 'p'
      AND c.conkey = ARRAY[v_item_id_attnum]::smallint[]
  ) THEN
    RAISE EXCEPTION
      'public.invoice_items.id must be the single-column primary key.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_constraint AS c
    WHERE c.contype = 'f'
      AND c.conrelid = v_invoices
      AND c.confrelid = v_companies
      AND c.conkey = ARRAY[v_invoice_company_id_attnum]::smallint[]
      AND c.confkey = ARRAY[v_company_id_attnum]::smallint[]
      AND c.confdeltype = 'r'
  ) THEN
    RAISE EXCEPTION
      'Expected public.invoices.company_id -> public.companies.id with ON DELETE RESTRICT.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_constraint AS c
    WHERE c.contype = 'f'
      AND c.conrelid = v_invoice_items
      AND c.confrelid = v_invoices
      AND c.conkey = ARRAY[v_item_invoice_id_attnum]::smallint[]
      AND c.confkey = ARRAY[v_invoice_id_attnum]::smallint[]
  ) THEN
    RAISE EXCEPTION
      'Expected public.invoice_items.invoice_id to reference public.invoices.id.';
  END IF;

  WITH expected(table_name, policy_name, command) AS (
    VALUES
      ('invoices', 'invoices_company_select', 'SELECT'),
      ('invoices', 'invoices_company_insert', 'INSERT'),
      ('invoices', 'invoices_company_update', 'UPDATE'),
      ('invoices', 'invoices_company_delete', 'DELETE'),
      ('invoice_items', 'invoice_items_company_select', 'SELECT'),
      ('invoice_items', 'invoice_items_company_insert', 'INSERT'),
      ('invoice_items', 'invoice_items_company_update', 'UPDATE'),
      ('invoice_items', 'invoice_items_company_delete', 'DELETE')
  )
  SELECT pg_catalog.string_agg(
           pg_catalog.format('%I.%I (%s)', expected.table_name, expected.policy_name, expected.command),
           ', ' ORDER BY expected.table_name, expected.policy_name
         )
  INTO v_missing_policies
  FROM expected
  WHERE NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_policies AS policy
    WHERE policy.schemaname = 'public'
      AND policy.tablename::text = expected.table_name
      AND policy.policyname::text = expected.policy_name
      AND policy.cmd = expected.command
      AND policy.roles @> ARRAY['authenticated']::name[]
      AND (
        COALESCE(policy.qual, '') || ' ' || COALESCE(policy.with_check, '')
      ) ILIKE '%my_company_id%'
      AND (
        expected.table_name = 'invoices'
        OR (
          COALESCE(policy.qual, '') || ' ' || COALESCE(policy.with_check, '')
        ) ILIKE '%invoices%'
      )
  );

  IF v_missing_policies IS NOT NULL THEN
    RAISE EXCEPTION
      'Expected company-wide authenticated invoice RLS policies are missing or incompatible: %.',
      v_missing_policies;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_policies AS policy
    WHERE policy.schemaname = 'public'
      AND policy.tablename::text IN ('invoices', 'invoice_items')
      AND policy.policyname::text NOT IN (
        'invoices_company_select',
        'invoices_company_insert',
        'invoices_company_update',
        'invoices_company_delete',
        'invoice_items_company_select',
        'invoice_items_company_insert',
        'invoice_items_company_update',
        'invoice_items_company_delete'
      )
  ) THEN
    RAISE EXCEPTION
      'Unexpected invoice RLS policies exist. Review them before restoring the invoice RPC.';
  END IF;

  IF v_save_invoice IS NOT NULL
     AND (
       pg_catalog.pg_get_function_result(v_save_invoice) <> 'uuid'
       OR (
         SELECT p.proargnames
         FROM pg_catalog.pg_proc AS p
         WHERE p.oid = v_save_invoice
       ) IS DISTINCT FROM ARRAY['p_invoice', 'p_items']::text[]
     ) THEN
    RAISE EXCEPTION
      'Existing public.save_invoice(jsonb,jsonb) has an incompatible return type or parameter names; it was not dropped.';
  END IF;
END;
$preflight$;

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
  v_affected_rows integer;
  v_quantity numeric;
  v_price numeric;
  v_subtotal numeric := 0;
  v_vat_rate numeric;
  v_vat_amount numeric;
  v_grand_total numeric;
BEGIN
  IF auth.uid() IS NULL OR v_company_id IS NULL THEN
    RAISE EXCEPTION 'An approved company membership is required to manage invoices.'
      USING ERRCODE = '42501';
  END IF;
  IF p_invoice IS NULL OR pg_catalog.jsonb_typeof(p_invoice) <> 'object' THEN
    RAISE EXCEPTION 'p_invoice must be a JSON object.';
  END IF;
  IF p_items IS NULL OR pg_catalog.jsonb_typeof(p_items) <> 'array' THEN
    RAISE EXCEPTION 'p_items must be a JSON array.';
  END IF;
  IF NULLIF(pg_catalog.btrim(p_invoice ->> 'paymentTerms'), '') IS NOT NULL THEN
    RAISE EXCEPTION
      'Cannot save paymentTerms: public.invoices has no payment_terms column.';
  END IF;
  IF COALESCE(NULLIF(p_invoice ->> 'discount', '')::numeric, 0) <> 0 THEN
    RAISE EXCEPTION
      'Cannot save a non-zero discount: public.invoices has no discount column and the application has no discount calculation rule.';
  END IF;

  v_vat_rate := COALESCE(NULLIF(p_invoice ->> 'vatRate', '')::numeric, 0);
  IF v_vat_rate < 0 OR v_vat_rate > 100 THEN
    RAISE EXCEPTION 'vatRate must be between 0 and 100.';
  END IF;

  FOR v_item IN SELECT pg_catalog.jsonb_array_elements(p_items)
  LOOP
    IF pg_catalog.jsonb_typeof(v_item) IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION 'Each invoice item must be a JSON object.';
    END IF;

    v_quantity := COALESCE(
      NULLIF(v_item ->> 'qty', '')::numeric,
      NULLIF(v_item ->> 'quantity', '')::numeric
    );
    v_price := COALESCE(
      NULLIF(v_item ->> 'price', '')::numeric,
      NULLIF(v_item ->> 'unit_price', '')::numeric
    );
    IF v_quantity IS NULL OR v_price IS NULL THEN
      RAISE EXCEPTION 'Each invoice item must include numeric qty and price.';
    END IF;
    v_subtotal := v_subtotal + pg_catalog.round(v_quantity * v_price, 2);
  END LOOP;

  v_subtotal := pg_catalog.round(v_subtotal, 2);
  v_vat_amount := pg_catalog.round(v_subtotal * v_vat_rate / 100, 2);
  v_grand_total := pg_catalog.round(v_subtotal + v_vat_amount, 2);

  v_invoice_id := NULLIF(p_invoice ->> 'id', '')::uuid;
  IF v_invoice_id IS NULL THEN
    v_invoice_id := pg_catalog.gen_random_uuid();
  END IF;

  SELECT i.company_id
  INTO v_existing_company_id
  FROM public.invoices AS i
  WHERE i.id = v_invoice_id
  FOR UPDATE;

  IF FOUND AND v_existing_company_id IS DISTINCT FROM v_company_id THEN
    RAISE EXCEPTION 'Invoices cannot be changed across companies.'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.invoices AS target (
    id, company_id, invoice_date, due_date, customer_name, customer_address,
    customer_trn, customer_contact, customer_email, po_reference, vat_amount,
    grand_total, total_cost, total_profit, status, notes
  )
  VALUES (
    v_invoice_id,
    v_company_id,
    COALESCE(p_invoice ->> 'date', p_invoice ->> 'invoice_date')::date,
    NULLIF(COALESCE(p_invoice ->> 'dueDate', p_invoice ->> 'due_date'), '')::date,
    COALESCE(p_invoice #>> '{customer,name}', p_invoice ->> 'customer_name'),
    COALESCE(p_invoice #>> '{customer,address}', p_invoice ->> 'customer_address'),
    NULLIF(COALESCE(p_invoice #>> '{customer,trn}', p_invoice ->> 'customer_trn'), ''),
    NULLIF(COALESCE(p_invoice #>> '{customer,contact}', p_invoice ->> 'customer_contact'), ''),
    NULLIF(COALESCE(p_invoice #>> '{customer,email}', p_invoice ->> 'customer_email'), ''),
    NULLIF(COALESCE(p_invoice ->> 'reference', p_invoice ->> 'po_reference'), ''),
    v_vat_amount,
    v_grand_total,
    COALESCE((p_invoice ->> 'total_cost')::numeric, 0),
    (p_invoice ->> 'total_profit')::numeric,
    COALESCE(NULLIF(p_invoice ->> 'status', ''), 'finalized'),
    NULLIF(p_invoice ->> 'notes', '')
  )
  ON CONFLICT (id) DO UPDATE SET
    company_id = v_company_id,
    invoice_date = EXCLUDED.invoice_date,
    due_date = EXCLUDED.due_date,
    customer_name = EXCLUDED.customer_name,
    customer_address = EXCLUDED.customer_address,
    customer_trn = EXCLUDED.customer_trn,
    customer_contact = EXCLUDED.customer_contact,
    customer_email = EXCLUDED.customer_email,
    po_reference = EXCLUDED.po_reference,
    vat_amount = EXCLUDED.vat_amount,
    grand_total = EXCLUDED.grand_total,
    total_cost = EXCLUDED.total_cost,
    total_profit = EXCLUDED.total_profit,
    status = EXCLUDED.status,
    notes = EXCLUDED.notes,
    updated_at = pg_catalog.now()
  WHERE target.company_id = v_company_id;

  GET DIAGNOSTICS v_affected_rows = ROW_COUNT;
  IF v_affected_rows <> 1 THEN
    RAISE EXCEPTION 'Invoice was not saved in the approved company.'
      USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.invoice_items
  WHERE invoice_id = v_invoice_id;

  FOR v_item IN SELECT pg_catalog.jsonb_array_elements(p_items)
  LOOP
    IF pg_catalog.jsonb_typeof(v_item) IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION 'Each invoice item must be a JSON object.';
    END IF;

    INSERT INTO public.invoice_items (
      id, invoice_id, item_code, description, quantity, uom, unit_price,
      unit_cost
    )
    VALUES (
      COALESCE(NULLIF(v_item ->> 'id', '')::uuid, pg_catalog.gen_random_uuid()),
      v_invoice_id,
      NULLIF(COALESCE(v_item ->> 'code', v_item ->> 'item_code'), ''),
      v_item ->> 'description',
      COALESCE(
        NULLIF(v_item ->> 'qty', '')::numeric,
        NULLIF(v_item ->> 'quantity', '')::numeric
      ),
      COALESCE(
        NULLIF(COALESCE(v_item ->> 'unit', v_item ->> 'uom'), ''),
        'ea'
      ),
      COALESCE(
        NULLIF(v_item ->> 'price', '')::numeric,
        NULLIF(v_item ->> 'unit_price', '')::numeric
      ),
      NULLIF(COALESCE(v_item ->> 'unitCost', v_item ->> 'unit_cost'), '')::numeric
    );
  END LOOP;

  RETURN v_invoice_id;
END;
$function$;

ALTER FUNCTION public.save_invoice(jsonb, jsonb) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.save_invoice(jsonb, jsonb)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.save_invoice(jsonb, jsonb) TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
