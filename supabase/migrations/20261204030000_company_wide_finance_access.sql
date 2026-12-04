BEGIN;

DO $preflight$
DECLARE
  v_my_company oid := pg_catalog.to_regprocedure('public.my_company_id()')::oid;
  v_function_definition text;
  v_missing_columns text;
  v_expected_fk record;
  v_source_relation oid;
  v_target_relation oid;
  v_source_attnum smallint;
  v_target_attnum smallint;
  v_fk_exists boolean;
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'Apply this migration as the Supabase postgres role.';
  END IF;

  IF pg_catalog.to_regclass('public.companies') IS NULL
     OR pg_catalog.to_regclass('public.document_studio_profiles') IS NULL
     OR pg_catalog.to_regclass('public.company_members') IS NULL
     OR pg_catalog.to_regclass('public.invoices') IS NULL
     OR pg_catalog.to_regclass('public.invoice_items') IS NULL
     OR pg_catalog.to_regclass('public.profit_loss_records') IS NULL
     OR pg_catalog.to_regclass('public.profit_loss_cost_items') IS NULL THEN
    RAISE EXCEPTION
      'Expected company authorization and all four finance tables. No policies or grants were changed.';
  END IF;

  IF v_my_company IS NULL
     OR pg_catalog.pg_get_function_result(v_my_company) <> 'uuid'
     OR NOT (SELECT p.prosecdef FROM pg_catalog.pg_proc AS p WHERE p.oid = v_my_company)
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

  v_function_definition := pg_catalog.lower(pg_catalog.pg_get_functiondef(v_my_company));
  IF pg_catalog.strpos(v_function_definition, 'company_members') = 0
     OR pg_catalog.strpos(v_function_definition, 'profiles') = 0
     OR pg_catalog.strpos(v_function_definition, 'auth.uid()') = 0
     OR pg_catalog.strpos(v_function_definition, 'approval_status') = 0
     OR pg_catalog.strpos(v_function_definition, 'approved') = 0 THEN
    RAISE EXCEPTION
      'public.my_company_id() does not match the approved-company-membership contract. No policies or grants were changed.';
  END IF;

  WITH expected(table_name, column_name) AS (
    VALUES
      ('companies', 'id'),
      ('invoices', 'id'),
      ('invoices', 'company_id'),
      ('invoice_items', 'invoice_id'),
      ('profit_loss_records', 'id'),
      ('profit_loss_records', 'company_id'),
      ('profit_loss_records', 'linked_invoice_id'),
      ('profit_loss_cost_items', 'record_id')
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
      AND col.data_type = 'uuid'
  );

  IF v_missing_columns IS NOT NULL THEN
    RAISE EXCEPTION
      'Expected UUID relationship columns are missing or have another type: %. No policies or grants were changed.',
      v_missing_columns;
  END IF;

  FOR v_expected_fk IN
    SELECT *
    FROM (
      VALUES
        ('invoices', 'company_id', 'companies', 'id', 'r'::"char"),
        ('invoice_items', 'invoice_id', 'invoices', 'id', NULL::"char"),
        ('profit_loss_records', 'company_id', 'companies', 'id', 'r'::"char"),
        ('profit_loss_records', 'linked_invoice_id', 'invoices', 'id', 'n'::"char"),
        ('profit_loss_cost_items', 'record_id', 'profit_loss_records', 'id', 'c'::"char")
    ) AS expected(source_table, source_column, target_table, target_column, delete_action)
  LOOP
    v_source_relation := pg_catalog.to_regclass(
      pg_catalog.format('public.%I', v_expected_fk.source_table)
    );
    v_target_relation := pg_catalog.to_regclass(
      pg_catalog.format('public.%I', v_expected_fk.target_table)
    );

    SELECT a.attnum
    INTO v_source_attnum
    FROM pg_catalog.pg_attribute AS a
    WHERE a.attrelid = v_source_relation
      AND a.attname = v_expected_fk.source_column
      AND a.attnum > 0
      AND NOT a.attisdropped;

    SELECT a.attnum
    INTO v_target_attnum
    FROM pg_catalog.pg_attribute AS a
    WHERE a.attrelid = v_target_relation
      AND a.attname = v_expected_fk.target_column
      AND a.attnum > 0
      AND NOT a.attisdropped;

    SELECT EXISTS (
      SELECT 1
      FROM pg_catalog.pg_constraint AS fk
      WHERE fk.contype = 'f'
        AND fk.conrelid = v_source_relation
        AND fk.confrelid = v_target_relation
        AND fk.conkey = ARRAY[v_source_attnum]::smallint[]
        AND fk.confkey = ARRAY[v_target_attnum]::smallint[]
        AND (
          v_expected_fk.delete_action IS NULL
          OR fk.confdeltype = v_expected_fk.delete_action
        )
    )
    INTO v_fk_exists;

    IF NOT v_fk_exists THEN
      RAISE EXCEPTION
        'Expected foreign key %.% -> %.% (%). No policies or grants were changed.',
        v_expected_fk.source_table,
        v_expected_fk.source_column,
        v_expected_fk.target_table,
        v_expected_fk.target_column,
        CASE v_expected_fk.delete_action
          WHEN 'r' THEN 'ON DELETE RESTRICT'
          WHEN 'n' THEN 'ON DELETE SET NULL'
          WHEN 'c' THEN 'ON DELETE CASCADE'
          ELSE 'ON DELETE action unspecified by the existing migrations'
        END;
    END IF;
  END LOOP;
END;
$preflight$;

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
        'invoices',
        'invoice_items',
        'profit_loss_records',
        'profit_loss_cost_items'
      )
  LOOP
    EXECUTE pg_catalog.format(
      'DROP POLICY %I ON %I.%I',
      v_policy.policyname,
      v_policy.schemaname,
      v_policy.tablename
    );
  END LOOP;
END;
$replace_finance_policies$;

CREATE POLICY invoices_company_select ON public.invoices
FOR SELECT TO authenticated
USING (company_id = public.my_company_id());
CREATE POLICY invoices_company_insert ON public.invoices
FOR INSERT TO authenticated
WITH CHECK (company_id = public.my_company_id());
CREATE POLICY invoices_company_update ON public.invoices
FOR UPDATE TO authenticated
USING (company_id = public.my_company_id())
WITH CHECK (company_id = public.my_company_id());
CREATE POLICY invoices_company_delete ON public.invoices
FOR DELETE TO authenticated
USING (company_id = public.my_company_id());

CREATE POLICY invoice_items_company_select ON public.invoice_items
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.invoices AS invoice
    WHERE invoice.id = invoice_items.invoice_id
      AND invoice.company_id = public.my_company_id()
  )
);
CREATE POLICY invoice_items_company_insert ON public.invoice_items
FOR INSERT TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.invoices AS invoice
    WHERE invoice.id = invoice_items.invoice_id
      AND invoice.company_id = public.my_company_id()
  )
);
CREATE POLICY invoice_items_company_update ON public.invoice_items
FOR UPDATE TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.invoices AS invoice
    WHERE invoice.id = invoice_items.invoice_id
      AND invoice.company_id = public.my_company_id()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.invoices AS invoice
    WHERE invoice.id = invoice_items.invoice_id
      AND invoice.company_id = public.my_company_id()
  )
);
CREATE POLICY invoice_items_company_delete ON public.invoice_items
FOR DELETE TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.invoices AS invoice
    WHERE invoice.id = invoice_items.invoice_id
      AND invoice.company_id = public.my_company_id()
  )
);

CREATE POLICY profit_loss_records_company_select ON public.profit_loss_records
FOR SELECT TO authenticated
USING (company_id = public.my_company_id());
CREATE POLICY profit_loss_records_company_insert ON public.profit_loss_records
FOR INSERT TO authenticated
WITH CHECK (company_id = public.my_company_id());
CREATE POLICY profit_loss_records_company_update ON public.profit_loss_records
FOR UPDATE TO authenticated
USING (company_id = public.my_company_id())
WITH CHECK (company_id = public.my_company_id());
CREATE POLICY profit_loss_records_company_delete ON public.profit_loss_records
FOR DELETE TO authenticated
USING (company_id = public.my_company_id());

CREATE POLICY profit_loss_cost_items_company_select ON public.profit_loss_cost_items
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.profit_loss_records AS parent_record
    WHERE parent_record.id = profit_loss_cost_items.record_id
      AND parent_record.company_id = public.my_company_id()
  )
);
CREATE POLICY profit_loss_cost_items_company_insert ON public.profit_loss_cost_items
FOR INSERT TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.profit_loss_records AS parent_record
    WHERE parent_record.id = profit_loss_cost_items.record_id
      AND parent_record.company_id = public.my_company_id()
  )
);
CREATE POLICY profit_loss_cost_items_company_update ON public.profit_loss_cost_items
FOR UPDATE TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.profit_loss_records AS parent_record
    WHERE parent_record.id = profit_loss_cost_items.record_id
      AND parent_record.company_id = public.my_company_id()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.profit_loss_records AS parent_record
    WHERE parent_record.id = profit_loss_cost_items.record_id
      AND parent_record.company_id = public.my_company_id()
  )
);
CREATE POLICY profit_loss_cost_items_company_delete ON public.profit_loss_cost_items
FOR DELETE TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.profit_loss_records AS parent_record
    WHERE parent_record.id = profit_loss_cost_items.record_id
      AND parent_record.company_id = public.my_company_id()
  )
);

REVOKE ALL PRIVILEGES ON TABLE
  public.invoices,
  public.invoice_items,
  public.profit_loss_records,
  public.profit_loss_cost_items
FROM PUBLIC, anon;

DO $revoke_unauthorized_column_grants$
DECLARE
  v_column record;
BEGIN
  FOR v_column IN
    SELECT n.nspname, c.relname, a.attname
    FROM pg_catalog.pg_class AS c
    JOIN pg_catalog.pg_namespace AS n
      ON n.oid = c.relnamespace
    JOIN pg_catalog.pg_attribute AS a
      ON a.attrelid = c.oid
     AND a.attnum > 0
     AND NOT a.attisdropped
    WHERE n.nspname = 'public'
      AND c.relname IN (
        'invoices',
        'invoice_items',
        'profit_loss_records',
        'profit_loss_cost_items'
      )
  LOOP
    EXECUTE pg_catalog.format(
      'REVOKE SELECT (%I), INSERT (%I), UPDATE (%I), REFERENCES (%I) ON TABLE %I.%I FROM PUBLIC, anon',
      v_column.attname,
      v_column.attname,
      v_column.attname,
      v_column.attname,
      v_column.nspname,
      v_column.relname
    );
  END LOOP;
END;
$revoke_unauthorized_column_grants$;

GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.invoices,
  public.invoice_items,
  public.profit_loss_records,
  public.profit_loss_cost_items
TO authenticated;
REVOKE ALL ON FUNCTION public.my_company_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_company_id() TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
