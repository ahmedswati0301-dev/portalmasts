BEGIN;

DO $migration_check$
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION
      'Apply this migration as the Supabase postgres role so the trigger function has the expected owner.';
  END IF;
  IF pg_catalog.to_regclass('public.companies') IS NULL
     OR pg_catalog.to_regclass('public.document_studio_profiles') IS NULL
     OR pg_catalog.to_regclass('public.company_members') IS NULL THEN
    RAISE EXCEPTION 'Apply the company-auth migration before this migration.';
  END IF;
  IF (
    SELECT pg_catalog.count(*)
    FROM public.companies
    WHERE is_default
  ) <> 1 THEN
    RAISE EXCEPTION 'Exactly one default company is required for first-sign-in admin bootstrap.';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'auth'
      AND table_name = 'users'
      AND column_name = 'last_sign_in_at'
  ) THEN
    RAISE EXCEPTION 'auth.users.last_sign_in_at is required to detect sign-ins.';
  END IF;
  IF pg_catalog.to_regclass('public.document_studio_admin_bootstrap_state') IS NOT NULL THEN
    RAISE EXCEPTION 'The first-sign-in admin bootstrap state table already exists.';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_trigger
    WHERE tgrelid = 'auth.users'::pg_catalog.regclass
      AND tgname = 'document_studio_promote_first_signin_admin'
      AND NOT tgisinternal
  ) THEN
    RAISE EXCEPTION 'The first-sign-in admin trigger already exists.';
  END IF;
END;
$migration_check$;

CREATE TABLE public.document_studio_admin_bootstrap_state (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  claimed_by uuid,
  claimed_at timestamptz,
  CHECK ((claimed_by IS NULL) = (claimed_at IS NULL))
);
COMMENT ON TABLE public.document_studio_admin_bootstrap_state IS
  'Internal one-time record of the first post-migration Supabase sign-in promoted to company admin.';
INSERT INTO public.document_studio_admin_bootstrap_state (singleton)
VALUES (true);

ALTER TABLE public.document_studio_admin_bootstrap_state ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.document_studio_admin_bootstrap_state
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.document_studio_promote_first_signin_admin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_claimed_by uuid;
  v_company_id uuid;
  v_approval_status text;
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(104013, 2);

  SELECT s.claimed_by
  INTO v_claimed_by
  FROM public.document_studio_admin_bootstrap_state AS s
  WHERE s.singleton
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'First-sign-in admin bootstrap state is missing.';
  END IF;
  IF v_claimed_by IS NOT NULL THEN
    RETURN NEW;
  END IF;

  SELECT c.id
  INTO v_company_id
  FROM public.companies AS c
  WHERE c.is_default
  FOR UPDATE;
  IF v_company_id IS NULL THEN
    RAISE EXCEPTION 'No default company exists for first-sign-in admin bootstrap.';
  END IF;

  INSERT INTO public.document_studio_profiles (id, email, display_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data ->> 'display_name', NEW.raw_user_meta_data ->> 'full_name', '')
  )
  ON CONFLICT (id) DO NOTHING;

  SELECT p.approval_status
  INTO v_approval_status
  FROM public.document_studio_profiles AS p
  WHERE p.id = NEW.id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'The first-sign-in account profile is missing.';
  END IF;
  IF v_approval_status IN ('rejected', 'suspended') THEN
    RETURN NEW;
  END IF;
  IF EXISTS (
    SELECT 1
    FROM public.company_members AS m
    WHERE m.user_id = NEW.id
      AND m.company_id <> v_company_id
  ) THEN
    RETURN NEW;
  END IF;

  UPDATE public.document_studio_profiles
  SET approval_status = 'approved',
      updated_at = pg_catalog.now()
  WHERE id = NEW.id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Could not approve the first-sign-in admin account.';
  END IF;

  UPDATE public.company_members
  SET role = 'member'
  WHERE company_id = v_company_id
    AND role = 'admin'
    AND user_id <> NEW.id;

  INSERT INTO public.company_members (company_id, user_id, role)
  VALUES (v_company_id, NEW.id, 'admin')
  ON CONFLICT (user_id) DO UPDATE
  SET role = 'admin';

  UPDATE public.document_studio_admin_bootstrap_state
  SET claimed_by = NEW.id,
      claimed_at = pg_catalog.now()
  WHERE singleton
    AND claimed_by IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'First-sign-in admin bootstrap was claimed concurrently.';
  END IF;

  RETURN NEW;
END;
$function$;
ALTER FUNCTION public.document_studio_promote_first_signin_admin() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.document_studio_promote_first_signin_admin()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER document_studio_promote_first_signin_admin
AFTER UPDATE OF last_sign_in_at ON auth.users
FOR EACH ROW
WHEN (
  OLD.last_sign_in_at IS DISTINCT FROM NEW.last_sign_in_at
  AND NEW.last_sign_in_at IS NOT NULL
)
EXECUTE FUNCTION public.document_studio_promote_first_signin_admin();

NOTIFY pgrst, 'reload schema';
COMMIT;
