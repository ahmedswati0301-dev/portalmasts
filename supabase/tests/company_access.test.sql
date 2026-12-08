-- Run only in a disposable Supabase project after existing_auth_users.setup.sql
-- and all reviewed migrations. Never run this fixture against production.
BEGIN;

DO $precondition_and_security_checks$
DECLARE
  v_function_count integer;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.document_studio_profiles
    WHERE id = '4f7fd646-dfb5-448a-8884-2ff73ea22c77'
      AND approval_status = 'approved'
  ) OR NOT EXISTS (
    SELECT 1 FROM public.company_members
    WHERE user_id = '4f7fd646-dfb5-448a-8884-2ff73ea22c77'
      AND role = 'admin'
  ) THEN
    RAISE EXCEPTION 'The designated existing Auth user is not the approved company admin.';
  END IF;

  SELECT pg_catalog.count(*) INTO v_function_count
  FROM pg_catalog.pg_proc AS p
  JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.prosecdef
    AND p.proname IN (
      'document_studio_handle_auth_signup', 'my_company_id', 'is_company_admin',
      'are_company_members', 'get_my_access', 'get_company_users',
      'admin_manage_user'
    )
    AND pg_catalog.pg_get_userbyid(p.proowner) = 'postgres'
    AND EXISTS (
      SELECT 1
      FROM pg_catalog.unnest(p.proconfig) AS cfg(setting)
      WHERE pg_catalog.replace(cfg.setting, 'search_path=', '') IN ('', '""')
    );
  IF v_function_count <> 7 THEN
    RAISE EXCEPTION 'A SECURITY DEFINER function has an unexpected owner or non-empty search_path.';
  END IF;

  IF NOT (
    SELECT relrowsecurity FROM pg_catalog.pg_class
    WHERE oid = 'public.invoices'::pg_catalog.regclass
  ) OR NOT (
    SELECT relrowsecurity FROM pg_catalog.pg_class
    WHERE oid = 'public.invoice_items'::pg_catalog.regclass
  ) THEN
    RAISE EXCEPTION 'Invoice RLS must remain enabled.';
  END IF;
  IF NOT (
    SELECT relrowsecurity FROM pg_catalog.pg_class
    WHERE oid = 'public.profit_loss_records'::pg_catalog.regclass
  ) OR NOT (
    SELECT relrowsecurity FROM pg_catalog.pg_class
    WHERE oid = 'public.profit_loss_cost_items'::pg_catalog.regclass
  ) THEN
    RAISE EXCEPTION 'Profit & Loss RLS must remain enabled.';
  END IF;
  IF NOT (
    SELECT relrowsecurity FROM pg_catalog.pg_class
    WHERE oid = 'public.doc_sequences'::pg_catalog.regclass
  ) OR NOT (
    SELECT relrowsecurity FROM pg_catalog.pg_class
    WHERE oid = 'public.serial_registry'::pg_catalog.regclass
  ) THEN
    RAISE EXCEPTION 'Invoice sequence RLS must remain enabled.';
  END IF;

  IF NOT pg_catalog.has_table_privilege('authenticated', 'public.invoices', 'SELECT')
     OR pg_catalog.has_table_privilege('authenticated', 'public.invoices', 'DELETE')
     OR pg_catalog.has_table_privilege('authenticated', 'public.invoices', 'INSERT')
     OR pg_catalog.has_table_privilege('authenticated', 'public.invoices', 'UPDATE')
     OR NOT pg_catalog.has_table_privilege('authenticated', 'public.invoice_items', 'SELECT')
     OR pg_catalog.has_table_privilege('authenticated', 'public.invoice_items', 'INSERT')
     OR pg_catalog.has_table_privilege('authenticated', 'public.invoice_items', 'UPDATE')
     OR pg_catalog.has_table_privilege('authenticated', 'public.invoice_items', 'DELETE') THEN
    RAISE EXCEPTION 'Invoice table grants do not match the RPC + RLS access design.';
  END IF;
  IF pg_catalog.has_table_privilege('anon', 'public.invoices', 'SELECT')
     OR pg_catalog.has_table_privilege('anon', 'public.invoices', 'INSERT')
     OR pg_catalog.has_table_privilege('anon', 'public.invoices', 'UPDATE')
     OR pg_catalog.has_table_privilege('anon', 'public.invoices', 'DELETE')
     OR pg_catalog.has_table_privilege('anon', 'public.invoice_items', 'SELECT')
     OR pg_catalog.has_table_privilege('anon', 'public.invoice_items', 'INSERT')
     OR pg_catalog.has_table_privilege('anon', 'public.invoice_items', 'UPDATE')
     OR pg_catalog.has_table_privilege('anon', 'public.invoice_items', 'DELETE')
     OR pg_catalog.has_table_privilege('anon', 'public.profit_loss_records', 'SELECT')
     OR pg_catalog.has_table_privilege('anon', 'public.profit_loss_records', 'INSERT')
     OR pg_catalog.has_table_privilege('anon', 'public.profit_loss_records', 'UPDATE')
     OR pg_catalog.has_table_privilege('anon', 'public.profit_loss_records', 'DELETE')
     OR pg_catalog.has_table_privilege('anon', 'public.profit_loss_cost_items', 'SELECT')
     OR pg_catalog.has_table_privilege('anon', 'public.profit_loss_cost_items', 'INSERT')
     OR pg_catalog.has_table_privilege('anon', 'public.profit_loss_cost_items', 'UPDATE')
     OR pg_catalog.has_table_privilege('anon', 'public.profit_loss_cost_items', 'DELETE')
     OR NOT pg_catalog.has_table_privilege(
       'authenticated', 'public.profit_loss_records', 'SELECT'
     )
     OR NOT pg_catalog.has_column_privilege(
       'authenticated', 'public.profit_loss_records', 'payment_status', 'UPDATE'
     )
     OR pg_catalog.has_column_privilege(
       'anon', 'public.profit_loss_records', 'payment_status', 'UPDATE'
     )
     OR NOT pg_catalog.has_table_privilege(
       'authenticated', 'public.profit_loss_cost_items', 'SELECT'
     )
     OR NOT pg_catalog.has_function_privilege(
       'authenticated', 'public.save_invoice(jsonb,jsonb)', 'EXECUTE'
     )
     OR NOT pg_catalog.has_function_privilege(
       'authenticated', 'public.delete_invoice(uuid)', 'EXECUTE'
     )
     OR NOT pg_catalog.has_function_privilege(
       'authenticated', 'public.peek_next_serial(text,integer)', 'EXECUTE'
     )
     OR pg_catalog.has_function_privilege(
       'anon', 'public.save_invoice(jsonb,jsonb)', 'EXECUTE'
     )
     OR pg_catalog.has_function_privilege(
       'anon', 'public.delete_invoice(uuid)', 'EXECUTE'
     )
     OR pg_catalog.has_function_privilege(
       'anon', 'public.peek_next_serial(text,integer)', 'EXECUTE'
     )
     OR NOT pg_catalog.has_function_privilege(
       'authenticated', 'public.save_profit_loss_record(jsonb,jsonb)', 'EXECUTE'
     )
     OR pg_catalog.has_function_privilege(
       'anon', 'public.save_profit_loss_record(jsonb,jsonb)', 'EXECUTE'
     )
     OR NOT pg_catalog.has_function_privilege(
       'authenticated', 'public.update_profit_loss_payment_status(uuid,text)', 'EXECUTE'
     )
     OR pg_catalog.has_function_privilege(
       'anon', 'public.update_profit_loss_payment_status(uuid,text)', 'EXECUTE'
     )
     OR pg_catalog.has_function_privilege(
       'anon', 'public.list_profit_loss_invoice_sources(integer,integer)', 'EXECUTE'
     ) THEN
    RAISE EXCEPTION 'Finance permissions are exposed to anon or missing for authenticated.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'profit_loss_records'
      AND column_name = 'customer_trn' AND is_nullable = 'NO'
  ) THEN
    RAISE EXCEPTION 'Profit & Loss customer_trn is missing or nullable.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'profit_loss_records'
      AND column_name = 'payment_status' AND is_nullable = 'NO'
      AND column_default LIKE '%unpaid%'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conrelid = 'public.profit_loss_records'::pg_catalog.regclass
      AND contype = 'c'
      AND conname = 'profit_loss_records_payment_status_check'
      AND pg_catalog.pg_get_constraintdef(oid) LIKE '%paid%'
      AND pg_catalog.pg_get_constraintdef(oid) LIKE '%unpaid%'
      AND pg_catalog.pg_get_constraintdef(oid) LIKE '%processing%'
  ) THEN
    RAISE EXCEPTION 'Profit & Loss payment status defaults or allowed values are invalid.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_indexes
    WHERE schemaname = 'public'
      AND indexname = 'profit_loss_records_linked_invoice_unique_idx'
      AND indexdef ILIKE '%UNIQUE%'
      AND indexdef ILIKE '%linked_invoice_id%'
  ) THEN
    RAISE EXCEPTION 'Duplicate linked Profit & Loss records are not prevented.';
  END IF;
END;
$precondition_and_security_checks$;

SET LOCAL ROLE anon;
DO $unauthenticated_rpc_denial$
DECLARE
  v_denied boolean;
BEGIN
  v_denied := false;
  BEGIN
    PERFORM * FROM public.get_my_access();
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  IF NOT v_denied THEN
    RAISE EXCEPTION 'anon can execute get_my_access.';
  END IF;

  v_denied := false;
  BEGIN
    PERFORM * FROM public.get_company_users();
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  IF NOT v_denied THEN
    RAISE EXCEPTION 'anon can execute get_company_users.';
  END IF;

  v_denied := false;
  BEGIN
    PERFORM public.admin_manage_user(
      '4f7fd646-dfb5-448a-8884-2ff73ea22c77', 'approve', NULL
    );
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  IF NOT v_denied THEN
    RAISE EXCEPTION 'anon can execute admin_manage_user.';
  END IF;
END;
$unauthenticated_rpc_denial$;
RESET ROLE;

-- These post-migration Auth inserts exercise later email and Google signups.
INSERT INTO auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
VALUES
  (
    '00000000-0000-4000-8000-000000000203', 'authenticated', 'authenticated',
    'email-pending@example.test', 'test-only', pg_catalog.now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"display_name":"Email Pending"}'::jsonb, pg_catalog.now(), pg_catalog.now()
  ),
  (
    '00000000-0000-4000-8000-000000000204', 'authenticated', 'authenticated',
    'google-pending@example.test', 'test-only', pg_catalog.now(),
    '{"provider":"google","providers":["google"]}'::jsonb,
    '{"full_name":"Google Pending"}'::jsonb, pg_catalog.now(), pg_catalog.now()
  );

DO $subsequent_signup_assertions$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.document_studio_profiles
    WHERE id = '00000000-0000-4000-8000-000000000203'
      AND approval_status = 'pending'
  ) OR NOT EXISTS (
    SELECT 1 FROM public.company_members
    WHERE user_id = '00000000-0000-4000-8000-000000000203'
      AND role = 'member'
  ) THEN
    RAISE EXCEPTION 'A subsequent email signup was not made a pending member.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.document_studio_profiles
    WHERE id = '00000000-0000-4000-8000-000000000204'
      AND approval_status = 'pending'
  ) OR NOT EXISTS (
    SELECT 1 FROM public.company_members
    WHERE user_id = '00000000-0000-4000-8000-000000000204'
      AND role = 'member'
  ) THEN
    RAISE EXCEPTION 'A subsequent Google signup was not made a pending member.';
  END IF;
END;
$subsequent_signup_assertions$;

SAVEPOINT before_empty_membership_signup;
DELETE FROM public.company_members;
INSERT INTO auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
VALUES (
  '00000000-0000-4000-8000-000000000205', 'authenticated', 'authenticated',
  'empty-company-signup@example.test', 'test-only', pg_catalog.now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  '{"display_name":"No Auto Admin"}'::jsonb, pg_catalog.now(), pg_catalog.now()
);
DO $empty_membership_no_auto_admin_assertion$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.document_studio_profiles
    WHERE id = '00000000-0000-4000-8000-000000000205'
      AND approval_status = 'pending'
  ) OR NOT EXISTS (
    SELECT 1 FROM public.company_members
    WHERE user_id = '00000000-0000-4000-8000-000000000205'
      AND role = 'member'
  ) OR EXISTS (
    SELECT 1 FROM public.company_members
    WHERE user_id = '00000000-0000-4000-8000-000000000205'
      AND role = 'admin'
  ) THEN
    RAISE EXCEPTION 'A signup was incorrectly promoted when no company memberships existed.';
  END IF;
END;
$empty_membership_no_auto_admin_assertion$;
ROLLBACK TO SAVEPOINT before_empty_membership_signup;

SELECT pg_catalog.set_config('request.jwt.claim.sub', '', true);
INSERT INTO public.invoices (
  owner_id, invoice_number, invoice_date, customer_name, customer_address,
  customer_trn, subtotal, vat_rate, vat_amount, grand_total, total_profit, status
)
VALUES (
  '4f7fd646-dfb5-448a-8884-2ff73ea22c77',
  'AUTHZ-TEST-COMPANY-SHARED',
  CURRENT_DATE,
  'Access policy test',
  'Disposable fixture',
  '100073868000003',
  100,
  0,
  0,
  100,
  100,
  'finalized'
);
INSERT INTO public.invoice_items (
  invoice_id, description, quantity, uom, unit_price, vat_rate, line_total
)
SELECT id, 'Shared access fixture', 1, 'ea', 100, 0, 100
FROM public.invoices
WHERE invoice_number = 'AUTHZ-TEST-COMPANY-SHARED';

SET LOCAL ROLE authenticated;

DO $access_and_escalation_assertions$
DECLARE
  v_access record;
  v_denied boolean;
  v_admin_invoice_count integer;
  v_admin_item_count integer;
  v_member_invoice_count integer;
  v_member_item_count integer;
  v_admin_company_id uuid;
  v_rpc_invoice_id uuid;
  v_optional_cost_invoice_id uuid;
  v_rpc_record_id uuid;
  v_rpc_item_id uuid;
  v_second_rpc_invoice_id uuid;
  v_third_rpc_invoice_id uuid;
  v_manual_record_id uuid;
  v_linked_record_id uuid;
  v_invoice_id uuid;
  v_denied_duplicate boolean;
BEGIN
  PERFORM pg_catalog.set_config(
    'request.jwt.claim.sub', '4f7fd646-dfb5-448a-8884-2ff73ea22c77', true
  );
  SELECT * INTO v_access FROM public.get_my_access();
  IF NOT FOUND
     OR v_access.approval_status <> 'approved'
     OR v_access.member_role <> 'admin'
     OR v_access.company_id IS NULL THEN
    RAISE EXCEPTION 'The designated Auth user did not receive the expected RPC result.';
  END IF;
  v_admin_company_id := v_access.company_id;

  v_optional_cost_invoice_id := public.save_invoice(
    pg_catalog.jsonb_build_object(
      'invoice_number', 'AUTHZ-TEST-COST-OPTIONAL-001',
      'invoice_date', CURRENT_DATE,
      'customer_name', 'Optional cost test',
      'customer_address', 'Disposable fixture',
      'status', 'finalized'
    ),
    pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'description', 'Item without a known cost',
      'quantity', 1,
      'uom', 'ea',
      'unit_price', 20
    ))
  );
  IF NOT EXISTS (
    SELECT 1
    FROM public.invoices AS i
    JOIN public.invoice_items AS item ON item.invoice_id = i.id
    WHERE i.id = v_optional_cost_invoice_id
      AND i.total_cost = 0
      AND item.unit_cost IS NULL
  ) THEN
    RAISE EXCEPTION 'A new invoice could not be saved with an unknown item cost.';
  END IF;

  PERFORM public.save_invoice(
    pg_catalog.jsonb_build_object(
      'id', v_optional_cost_invoice_id,
      'invoice_number', 'AUTHZ-TEST-COST-OPTIONAL-001',
      'invoice_date', CURRENT_DATE,
      'customer_name', 'Optional cost test',
      'customer_address', 'Disposable fixture',
      'status', 'finalized'
    ),
    pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'description', 'Item with cost added later',
      'quantity', 1,
      'uom', 'ea',
      'unit_price', 20,
      'unit_cost', 8
    ))
  );
  IF NOT EXISTS (
    SELECT 1
    FROM public.invoices AS i
    JOIN public.invoice_items AS item ON item.invoice_id = i.id
    WHERE i.id = v_optional_cost_invoice_id
      AND i.total_cost = 8
      AND item.unit_cost = 8
  ) THEN
    RAISE EXCEPTION 'An item cost could not be added after saving the invoice.';
  END IF;
  PERFORM public.delete_invoice(v_optional_cost_invoice_id);

  v_rpc_invoice_id := public.save_invoice(
    pg_catalog.jsonb_build_object(
      'invoice_number', 'AUTHZ-TEST-SAVE-RPC-001',
      'invoice_date', CURRENT_DATE,
      'customer_name', 'RPC access test',
      'customer_address', 'Disposable fixture',
      'customer_trn', '',
      'subtotal', 20,
      'vat_rate', 0,
      'vat_amount', 0,
      'grand_total', 20,
      'total_cost', 0,
      'total_profit', 20,
      'status', 'finalized'
    ),
    pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'description', 'RPC item fixture',
      'quantity', 1,
      'uom', 'ea',
      'unit_price', 20,
      'unit_cost', 0,
      'vat_rate', 0,
      'line_total', 20
    ))
  );
  PERFORM public.save_invoice(
    pg_catalog.jsonb_build_object(
      'id', v_rpc_invoice_id,
      'invoice_number', 'AUTHZ-TEST-SAVE-RPC-001',
      'invoice_date', CURRENT_DATE,
      'customer_name', 'RPC access test updated',
      'customer_address', 'Disposable fixture',
      'subtotal', 30,
      'vat_rate', 0,
      'vat_amount', 0,
      'grand_total', 30,
      'total_cost', 0,
      'total_profit', 30,
      'status', 'finalized'
    ),
    pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'description', 'Updated RPC item fixture',
      'quantity', 1,
      'uom', 'ea',
      'unit_price', 30,
      'unit_cost', 0,
      'vat_rate', 0,
      'line_total', 30
    ))
  );
  IF NOT EXISTS (
    SELECT 1 FROM public.invoices
    WHERE id = v_rpc_invoice_id AND customer_name = 'RPC access test updated'
  ) OR NOT EXISTS (
    SELECT 1 FROM public.invoice_items
    WHERE invoice_id = v_rpc_invoice_id AND description = 'Updated RPC item fixture'
  ) THEN
    RAISE EXCEPTION 'Authenticated invoice create/update via the secured RPC failed.';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM public.profit_loss_records AS r
    JOIN public.profit_loss_cost_items AS c ON c.record_id = r.id
    WHERE r.linked_invoice_id = v_rpc_invoice_id
      AND r.invoice_amount = 30
      AND c.source_invoice_item_id = (
        SELECT id FROM public.invoice_items
        WHERE invoice_id = v_rpc_invoice_id
      )
  ) THEN
    RAISE EXCEPTION 'Invoice save did not synchronize its Profit & Loss record and item cost.';
  END IF;
  SELECT r.id INTO v_rpc_record_id
  FROM public.profit_loss_records AS r
  WHERE r.linked_invoice_id = v_rpc_invoice_id;
  SELECT i.id INTO v_rpc_item_id
  FROM public.invoice_items AS i
  WHERE i.invoice_id = v_rpc_invoice_id;
  PERFORM public.save_profit_loss_record(
    pg_catalog.jsonb_build_object(
      'id', v_rpc_record_id,
      'customer_name', 'RPC access test updated',
      'customer_trn', '',
      'invoice_number', 'AUTHZ-TEST-SAVE-RPC-001',
      'po_number', '',
      'invoice_date', CURRENT_DATE,
      'invoice_amount', 30,
      'linked_invoice_id', v_rpc_invoice_id
    ),
    pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object(
        'label', 'Invoice item: Updated RPC item fixture',
        'amount', 0,
        'source_invoice_item_id', v_rpc_item_id
      ),
      pg_catalog.jsonb_build_object('label', 'Freight', 'amount', 2)
    )
  );
  IF NOT EXISTS (
    SELECT 1 FROM public.profit_loss_cost_items
    WHERE record_id = v_rpc_record_id
      AND source_invoice_item_id = v_rpc_item_id
  ) OR NOT EXISTS (
    SELECT 1 FROM public.profit_loss_cost_items
    WHERE record_id = v_rpc_record_id
      AND source_invoice_item_id IS NULL
      AND label = 'Freight'
      AND amount = 2
  ) THEN
    RAISE EXCEPTION 'Editing Profit & Loss removed an invoice-synchronized cost or manual cost.';
  END IF;

  v_second_rpc_invoice_id := public.save_invoice(
    pg_catalog.jsonb_build_object(
      'invoice_number', 'AUTHZ-TEST-SAVE-RPC-001',
      'invoice_date', CURRENT_DATE,
      'customer_name', 'Second RPC access test',
      'customer_address', 'Disposable fixture',
      'status', 'finalized'
    ),
    pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'description', 'Second RPC item fixture',
      'quantity', 1,
      'uom', 'ea',
      'unit_price', 10,
      'unit_cost', 0
    ))
  );
  IF NOT EXISTS (
    SELECT 1 FROM public.invoices
    WHERE id = v_second_rpc_invoice_id
      AND invoice_number = 'AUTHZ-TEST-SAVE-RPC-002'
  ) THEN
    RAISE EXCEPTION 'The invoice sequence did not advance atomically.';
  END IF;
  PERFORM public.delete_invoice(v_second_rpc_invoice_id);

  v_third_rpc_invoice_id := public.save_invoice(
    pg_catalog.jsonb_build_object(
      'invoice_number', 'AUTHZ-TEST-SAVE-RPC-001',
      'invoice_date', CURRENT_DATE,
      'customer_name', 'Third RPC access test',
      'customer_address', 'Disposable fixture',
      'status', 'finalized'
    ),
    pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'description', 'Third RPC item fixture',
      'quantity', 1,
      'uom', 'ea',
      'unit_price', 10,
      'unit_cost', 0
    ))
  );
  IF NOT EXISTS (
    SELECT 1 FROM public.invoices
    WHERE id = v_third_rpc_invoice_id
      AND invoice_number = 'AUTHZ-TEST-SAVE-RPC-003'
  ) THEN
    RAISE EXCEPTION 'A soft-deleted invoice number was reused.';
  END IF;
  PERFORM public.delete_invoice(v_third_rpc_invoice_id);

  PERFORM public.delete_invoice(v_rpc_invoice_id);
  IF NOT EXISTS (
    SELECT 1 FROM public.invoices
    WHERE id = v_rpc_invoice_id AND deleted_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'An approved member could not soft-delete a company invoice.';
  END IF;

  SELECT id INTO v_invoice_id
  FROM public.invoices WHERE invoice_number = 'AUTHZ-TEST-COMPANY-SHARED';
  v_manual_record_id := public.save_profit_loss_record(
    pg_catalog.jsonb_build_object(
      'customer_name', 'Manual P&L customer',
      'customer_trn', '100073868000003',
      'invoice_number', 'AUTHZ-PL-MANUAL',
      'po_number', 'PO-MANUAL',
      'invoice_date', CURRENT_DATE,
      'invoice_amount', 150,
      'payment_status', 'processing'
    ),
    pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object('label', 'Materials', 'amount', 100)
    )
  );
  v_linked_record_id := public.save_profit_loss_record(
    pg_catalog.jsonb_build_object(
      'customer_name', 'Ignored linked customer',
      'customer_trn', '',
      'invoice_number', 'IGNORED-LINKED-NUMBER',
      'invoice_date', CURRENT_DATE,
      'invoice_amount', 0,
      'linked_invoice_id', v_invoice_id
    ),
    '[]'::jsonb
  );
  IF NOT EXISTS (
    SELECT 1 FROM public.profit_loss_records
    WHERE id = v_manual_record_id
      AND linked_invoice_id IS NULL
      AND customer_trn = '100073868000003'
      AND cost_subtotal = 100
      AND cost_vat = 5
      AND total_cost = 105
      AND profit_loss = 45
      AND payment_status = 'processing'
  ) OR NOT EXISTS (
    SELECT 1 FROM public.profit_loss_records
    WHERE id = v_linked_record_id
      AND linked_invoice_id = v_invoice_id
      AND invoice_number = 'AUTHZ-TEST-COMPANY-SHARED'
      AND customer_trn = '100073868000003'
      AND payment_status = 'unpaid'
  ) THEN
    RAISE EXCEPTION 'Manual or invoice-linked Profit & Loss save did not preserve the contract.';
  END IF;

  PERFORM public.update_profit_loss_payment_status(v_manual_record_id, 'paid');
  IF NOT EXISTS (
    SELECT 1 FROM public.profit_loss_records
    WHERE id = v_manual_record_id AND payment_status = 'paid'
  ) THEN
    RAISE EXCEPTION 'An approved member could not update a Profit & Loss payment status.';
  END IF;

  v_denied_duplicate := false;
  BEGIN
    PERFORM public.save_profit_loss_record(
      pg_catalog.jsonb_build_object(
        'customer_name', 'Duplicate link',
        'customer_trn', '',
        'invoice_number', 'DUPLICATE-LINK',
        'invoice_date', CURRENT_DATE,
        'invoice_amount', 1,
        'linked_invoice_id', v_invoice_id
      ),
      '[]'::jsonb
    );
  EXCEPTION WHEN unique_violation THEN
    v_denied_duplicate := true;
  END;
  IF NOT v_denied_duplicate THEN
    RAISE EXCEPTION 'The same invoice was linked to more than one Profit & Loss record.';
  END IF;

  PERFORM pg_catalog.set_config(
    'request.jwt.claim.sub', '00000000-0000-4000-8000-000000000203', true
  );
  SELECT * INTO v_access FROM public.get_my_access();
  IF NOT FOUND
     OR v_access.approval_status <> 'pending'
     OR v_access.member_role <> 'member'
     OR v_access.company_id IS NOT NULL THEN
    RAISE EXCEPTION 'Pending email user received unexpected access details.';
  END IF;
  IF public.my_company_id() IS NOT NULL THEN
    RAISE EXCEPTION 'Pending user received a usable company ID.';
  END IF;
  IF (SELECT pg_catalog.count(*) FROM public.invoices) <> 0
     OR (SELECT pg_catalog.count(*) FROM public.invoice_items) <> 0 THEN
    RAISE EXCEPTION 'Pending user can read shared invoice data.';
  END IF;
  IF (SELECT pg_catalog.count(*) FROM public.profit_loss_records) <> 0
     OR (SELECT pg_catalog.count(*) FROM public.profit_loss_cost_items) <> 0 THEN
    RAISE EXCEPTION 'Pending user can read company Profit & Loss data.';
  END IF;

  v_denied := false;
  BEGIN
    PERFORM public.admin_manage_user(
      '00000000-0000-4000-8000-000000000203', 'approve', NULL
    );
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  IF NOT v_denied THEN
    RAISE EXCEPTION 'Pending user was able to approve itself.';
  END IF;

  v_denied := false;
  BEGIN
    UPDATE public.document_studio_profiles
    SET approval_status = 'approved'
    WHERE id = '00000000-0000-4000-8000-000000000203';
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  IF NOT v_denied THEN
    RAISE EXCEPTION 'Pending user was able to change its own approval status.';
  END IF;

  v_denied := false;
  BEGIN
    PERFORM public.admin_manage_user(
      '00000000-0000-4000-8000-000000000204', 'approve', NULL
    );
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  IF NOT v_denied THEN
    RAISE EXCEPTION 'Pending user was able to approve another signup.';
  END IF;

  PERFORM pg_catalog.set_config(
    'request.jwt.claim.sub', '4f7fd646-dfb5-448a-8884-2ff73ea22c77', true
  );
  PERFORM public.admin_manage_user(
    '00000000-0000-4000-8000-000000000202', 'approve', NULL
  );

  v_denied := false;
  BEGIN
    PERFORM public.admin_manage_user(
      '4f7fd646-dfb5-448a-8884-2ff73ea22c77', 'set_role', 'admin'
    );
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  IF NOT v_denied THEN
    RAISE EXCEPTION 'The administrator was able to change their own role.';
  END IF;

  SELECT pg_catalog.count(*) INTO v_admin_invoice_count
  FROM public.invoices WHERE invoice_number = 'AUTHZ-TEST-COMPANY-SHARED';
  SELECT pg_catalog.count(*) INTO v_admin_item_count
  FROM public.invoice_items AS item
  JOIN public.invoices AS invoice ON invoice.id = item.invoice_id
  WHERE invoice.invoice_number = 'AUTHZ-TEST-COMPANY-SHARED';

  PERFORM pg_catalog.set_config(
    'request.jwt.claim.sub', '00000000-0000-4000-8000-000000000202', true
  );
  SELECT * INTO v_access FROM public.get_my_access();
  IF NOT FOUND
     OR v_access.approval_status <> 'approved'
     OR v_access.member_role <> 'member'
     OR v_access.company_id IS DISTINCT FROM v_admin_company_id THEN
    RAISE EXCEPTION 'Approved member received an incorrect get_my_access result.';
  END IF;
  SELECT pg_catalog.count(*) INTO v_member_invoice_count
  FROM public.invoices WHERE invoice_number = 'AUTHZ-TEST-COMPANY-SHARED';
  SELECT pg_catalog.count(*) INTO v_member_item_count
  FROM public.invoice_items AS item
  JOIN public.invoices AS invoice ON invoice.id = item.invoice_id
  WHERE invoice.invoice_number = 'AUTHZ-TEST-COMPANY-SHARED';
  IF v_member_invoice_count <> 1 OR v_member_item_count <> 1
     OR v_admin_invoice_count <> v_member_invoice_count
     OR v_admin_item_count <> v_member_item_count THEN
    RAISE EXCEPTION 'Two approved company members do not see the same shared invoice rows.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.profit_loss_records
    WHERE id = v_manual_record_id AND customer_trn = '100073868000003'
  ) OR NOT EXISTS (
    SELECT 1 FROM public.profit_loss_cost_items
    WHERE record_id = v_manual_record_id AND label = 'Materials'
  ) THEN
    RAISE EXCEPTION 'Approved members cannot read their company Profit & Loss records and costs.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.get_company_users()
    WHERE id = '00000000-0000-4000-8000-000000000203'
       OR id = '00000000-0000-4000-8000-000000000204'
  ) THEN
    RAISE EXCEPTION 'A member can view pending signup requests.';
  END IF;

  v_denied := false;
  BEGIN
    UPDATE public.company_members
    SET role = 'admin'
    WHERE user_id = '00000000-0000-4000-8000-000000000202';
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  IF NOT v_denied THEN
    RAISE EXCEPTION 'Member was able to modify membership roles directly.';
  END IF;

  v_denied := false;
  BEGIN
    PERFORM public.admin_manage_user(
      '00000000-0000-4000-8000-000000000202', 'set_role', 'admin'
    );
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  IF NOT v_denied THEN
    RAISE EXCEPTION 'Member was able to promote itself through the admin RPC.';
  END IF;

  PERFORM pg_catalog.set_config(
    'request.jwt.claim.sub', '4f7fd646-dfb5-448a-8884-2ff73ea22c77', true
  );
  IF NOT EXISTS (
    SELECT 1 FROM public.get_company_users()
    WHERE id = '00000000-0000-4000-8000-000000000203'
      AND approval_status = 'pending'
  ) THEN
    RAISE EXCEPTION 'Admin cannot view the pending signup request.';
  END IF;
  PERFORM public.admin_manage_user(
    '00000000-0000-4000-8000-000000000203', 'reject', NULL
  );
  PERFORM public.admin_manage_user(
    '00000000-0000-4000-8000-000000000202', 'suspend', NULL
  );
END;
$access_and_escalation_assertions$;

DO $inactive_status_rpc_assertions$
DECLARE
  v_access record;
BEGIN
  PERFORM pg_catalog.set_config(
    'request.jwt.claim.sub', '00000000-0000-4000-8000-000000000203', true
  );
  SELECT * INTO v_access FROM public.get_my_access();
  IF NOT FOUND OR v_access.approval_status <> 'rejected'
     OR v_access.company_id IS NOT NULL
     OR public.my_company_id() IS NOT NULL THEN
    RAISE EXCEPTION 'Rejected account received a company ID or usable membership.';
  END IF;
  IF (SELECT pg_catalog.count(*) FROM public.invoices) <> 0
     OR (SELECT pg_catalog.count(*) FROM public.invoice_items) <> 0 THEN
    RAISE EXCEPTION 'Rejected account can read shared invoice data.';
  END IF;

  PERFORM pg_catalog.set_config(
    'request.jwt.claim.sub', '00000000-0000-4000-8000-000000000202', true
  );
  SELECT * INTO v_access FROM public.get_my_access();
  IF NOT FOUND OR v_access.approval_status <> 'suspended'
     OR v_access.company_id IS NOT NULL
     OR public.my_company_id() IS NOT NULL THEN
    RAISE EXCEPTION 'Suspended account received a company ID or usable membership.';
  END IF;
  IF (SELECT pg_catalog.count(*) FROM public.invoices) <> 0
     OR (SELECT pg_catalog.count(*) FROM public.invoice_items) <> 0 THEN
    RAISE EXCEPTION 'Suspended account can read shared invoice data.';
  END IF;
END;
$inactive_status_rpc_assertions$;

RESET ROLE;
ROLLBACK;
