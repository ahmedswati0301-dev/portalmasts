-- Run only in the same disposable project after setup.sql and the migration.
BEGIN;

DO $existing_user_bootstrap_assertions$
DECLARE
  v_unassigned_invoices integer;
BEGIN
  IF pg_catalog.pg_get_function_result(
       pg_catalog.to_regprocedure('public.get_my_access()')::oid
     ) <> 'TABLE(approval_status text, member_role text, company_id uuid)' THEN
    RAISE EXCEPTION 'get_my_access does not match the frontend RPC return contract.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.companies WHERE is_default
  ) OR NOT EXISTS (
    SELECT 1 FROM public.document_studio_profiles
    WHERE id = '4f7fd646-dfb5-448a-8884-2ff73ea22c77'
      AND approval_status = 'approved'
  ) OR NOT EXISTS (
    SELECT 1 FROM public.company_members
    WHERE user_id = '4f7fd646-dfb5-448a-8884-2ff73ea22c77'
      AND role = 'admin'
  ) THEN
    RAISE EXCEPTION 'The explicitly designated Auth user did not become the approved company admin.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM auth.users AS u
    LEFT JOIN public.document_studio_profiles AS p ON p.id = u.id
    LEFT JOIN public.company_members AS m ON m.user_id = u.id
    WHERE u.id <> '4f7fd646-dfb5-448a-8884-2ff73ea22c77'
      AND (
        p.id IS NULL
        OR p.approval_status <> 'pending'
        OR m.role <> 'member'
        OR m.company_id IS DISTINCT FROM (
          SELECT id FROM public.companies WHERE is_default
        )
      )
  ) THEN
    RAISE EXCEPTION 'An existing Auth user other than the designated admin was not kept a pending member.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.document_studio_profiles
    WHERE id = '00000000-0000-4000-8000-000000000202'
      AND approval_status = 'pending'
  ) OR NOT EXISTS (
    SELECT 1 FROM public.company_members
    WHERE user_id = '00000000-0000-4000-8000-000000000202'
      AND role = 'member'
  ) THEN
    RAISE EXCEPTION 'A later existing Auth user did not remain a pending member.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.invoices AS i
    JOIN public.companies AS c ON c.id = i.company_id
    WHERE i.invoice_number = 'AUTHZ-PRESERVED-COMPANY-001'
      AND c.is_default
  ) OR NOT EXISTS (
    SELECT 1
    FROM public.invoice_items AS item
    JOIN public.invoices AS i ON i.id = item.invoice_id
    WHERE i.invoice_number = 'AUTHZ-PRESERVED-COMPANY-001'
      AND item.description = 'Bootstrap preservation item'
  ) THEN
    RAISE EXCEPTION 'The migration did not preserve the existing invoice and invoice item.';
  END IF;

  SELECT pg_catalog.count(*) INTO v_unassigned_invoices
  FROM public.invoices
  WHERE company_id IS NULL;
  IF v_unassigned_invoices <> 0 THEN
    RAISE EXCEPTION 'Existing invoices were not assigned to the bootstrapped company.';
  END IF;
END;
$existing_user_bootstrap_assertions$;

SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config(
  'request.jwt.claim.sub',
  '4f7fd646-dfb5-448a-8884-2ff73ea22c77',
  true
);
DO $existing_admin_rpc_assertion$
DECLARE
  v_access record;
BEGIN
  SELECT * INTO v_access FROM public.get_my_access();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'get_my_access returned no row for the designated Auth user.';
  END IF;
  IF v_access.approval_status <> 'approved'
     OR v_access.member_role <> 'admin'
     OR v_access.company_id IS NULL THEN
    RAISE EXCEPTION 'get_my_access did not return approved admin access for the designated Auth user.';
  END IF;
END;
$existing_admin_rpc_assertion$;
RESET ROLE;

ROLLBACK;
