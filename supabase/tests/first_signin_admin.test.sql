-- Run only in the disposable project after existing_auth_users.setup.sql
-- and all migrations, including 20261204070000. Never run on production.
BEGIN;

DO $first_signin_admin_assertions$
DECLARE
  v_company_id uuid;
  v_claimed_by uuid;
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.document_studio_admin_bootstrap_state
    WHERE claimed_by IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'The first-sign-in admin bootstrap was already claimed.';
  END IF;

  SELECT id INTO v_company_id
  FROM public.companies
  WHERE is_default;
  IF v_company_id IS NULL THEN
    RAISE EXCEPTION 'The default company is missing.';
  END IF;

  UPDATE public.document_studio_profiles
  SET approval_status = 'rejected'
  WHERE id = '00000000-0000-4000-8000-000000000202';
  UPDATE auth.users
  SET last_sign_in_at = pg_catalog.now()
  WHERE id = '00000000-0000-4000-8000-000000000202';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'The rejected disposable Auth user is missing.';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM public.document_studio_admin_bootstrap_state
    WHERE claimed_by IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'A rejected account claimed first-sign-in admin.';
  END IF;

  UPDATE auth.users
  SET last_sign_in_at = pg_catalog.now() + interval '1 second'
  WHERE id = '00000000-0000-4000-8000-000000000201';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'The first eligible disposable Auth user is missing.';
  END IF;

  SELECT claimed_by INTO v_claimed_by
  FROM public.document_studio_admin_bootstrap_state
  WHERE singleton;
  IF v_claimed_by <> '00000000-0000-4000-8000-000000000201' THEN
    RAISE EXCEPTION 'The first eligible post-migration sign-in did not claim admin.';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM public.document_studio_profiles AS p
    JOIN public.company_members AS m ON m.user_id = p.id
    WHERE p.id = v_claimed_by
      AND p.approval_status = 'approved'
      AND m.company_id = v_company_id
      AND m.role = 'admin'
  ) THEN
    RAISE EXCEPTION 'The first signer was not approved as the company admin.';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM public.company_members
    WHERE company_id = v_company_id
      AND role = 'admin'
      AND user_id <> v_claimed_by
  ) THEN
    RAISE EXCEPTION 'A previous company admin was not demoted.';
  END IF;

  UPDATE auth.users
  SET last_sign_in_at = pg_catalog.now() + interval '2 seconds'
  WHERE id = '00000000-0000-4000-8000-000000000202';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'The later disposable Auth user is missing.';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM public.document_studio_admin_bootstrap_state
    WHERE claimed_by = '00000000-0000-4000-8000-000000000201'
  ) OR EXISTS (
    SELECT 1
    FROM public.company_members
    WHERE company_id = v_company_id
      AND user_id = '00000000-0000-4000-8000-000000000202'
      AND role = 'admin'
  ) THEN
    RAISE EXCEPTION 'A later sign-in incorrectly replaced the first admin.';
  END IF;
END;
$first_signin_admin_assertions$;

ROLLBACK;
