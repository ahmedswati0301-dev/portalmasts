BEGIN;

DO $migration_check$
DECLARE
  v_get_my_access_oid oid;
  v_get_my_access_result text;
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION
      'Apply this migration as the Supabase postgres role so SECURITY DEFINER functions have the expected owner.';
  END IF;
  IF pg_catalog.to_regclass('public.invoices') IS NULL
     OR pg_catalog.to_regclass('public.invoice_items') IS NULL THEN
    RAISE EXCEPTION 'Expected existing public.invoices and public.invoice_items tables.';
  END IF;
  IF pg_catalog.to_regclass('public.companies') IS NOT NULL
     OR pg_catalog.to_regclass('public.document_studio_profiles') IS NOT NULL
     OR pg_catalog.to_regclass('public.company_members') IS NOT NULL THEN
    RAISE EXCEPTION
      'One or more company authorization tables already exist. Inspect their definitions and data before applying this initial migration.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'invoices' AND column_name = 'company_id'
  ) THEN
    RAISE EXCEPTION
      'public.invoices.company_id already exists. Inspect the deployed schema and prepare a compatible follow-up migration.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'invoices' AND column_name = 'owner_id'
  ) THEN
    RAISE EXCEPTION 'Expected public.invoices.owner_id; inspect the deployed schema before applying.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'invoice_items' AND column_name = 'invoice_id'
  ) THEN
    RAISE EXCEPTION 'Expected public.invoice_items.invoice_id; inspect the deployed schema before applying.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'invoices' AND column_name = 'invoice_date'
  ) THEN
    RAISE EXCEPTION 'Expected public.invoices.invoice_date; inspect the deployed schema before applying.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'invoices'
      AND column_name IN ('id', 'owner_id') AND data_type = 'uuid'
    GROUP BY table_name
    HAVING pg_catalog.count(*) = 2
  ) THEN
    RAISE EXCEPTION 'Expected public.invoices.id and owner_id to be UUID columns.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'invoice_items'
      AND column_name = 'invoice_id' AND data_type = 'uuid'
  ) THEN
    RAISE EXCEPTION 'Expected public.invoice_items.invoice_id to be UUID.';
  END IF;
  IF NOT (
    SELECT relrowsecurity FROM pg_catalog.pg_class
    WHERE oid = 'public.invoices'::pg_catalog.regclass
  ) OR NOT (
    SELECT relrowsecurity FROM pg_catalog.pg_class
    WHERE oid = 'public.invoice_items'::pg_catalog.regclass
  ) THEN
    RAISE EXCEPTION 'RLS must already be enabled on both invoice tables; this migration will not disable or enable it.';
  END IF;

  v_get_my_access_oid := pg_catalog.to_regprocedure('public.get_my_access()')::oid;
  IF v_get_my_access_oid IS NOT NULL THEN
    v_get_my_access_result := pg_catalog.pg_get_function_result(v_get_my_access_oid);
    IF v_get_my_access_result <> 'TABLE(approval_status text, member_role text, company_id uuid)' THEN
      RAISE EXCEPTION
        'Existing public.get_my_access() has incompatible result %. Inspect it before applying this migration.',
        v_get_my_access_result;
    END IF;
  END IF;
END;
$migration_check$;

CREATE TABLE public.companies (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  name text NOT NULL,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE UNIQUE INDEX companies_one_default_idx ON public.companies (is_default) WHERE is_default;

CREATE TABLE public.document_studio_profiles (
  id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  email text NOT NULL,
  display_name text NOT NULL DEFAULT '',
  approval_status text NOT NULL DEFAULT 'pending'
    CHECK (approval_status IN ('pending', 'approved', 'rejected', 'suspended')),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);
CREATE INDEX document_studio_profiles_status_created_idx ON public.document_studio_profiles (approval_status, created_at);

CREATE TABLE public.company_members (
  company_id uuid NOT NULL REFERENCES public.companies (id) ON DELETE RESTRICT,
  user_id uuid NOT NULL REFERENCES public.document_studio_profiles (id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  PRIMARY KEY (company_id, user_id),
  UNIQUE (user_id)
);
CREATE INDEX company_members_user_idx ON public.company_members (user_id);

ALTER TABLE public.invoices
  ADD COLUMN company_id uuid REFERENCES public.companies (id) ON DELETE RESTRICT;
ALTER TABLE public.invoices
  ADD CONSTRAINT invoices_company_id_required CHECK (company_id IS NOT NULL) NOT VALID;
CREATE INDEX invoices_company_date_idx
  ON public.invoices (company_id, invoice_date DESC);
CREATE INDEX IF NOT EXISTS invoice_items_invoice_id_idx
  ON public.invoice_items (invoice_id);

CREATE OR REPLACE FUNCTION public.document_studio_handle_auth_signup()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_company_id uuid;
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(104013, 1);
  SELECT id INTO v_company_id
  FROM public.companies
  WHERE is_default
  FOR UPDATE;

  IF v_company_id IS NULL THEN
    INSERT INTO public.companies (name, is_default)
    VALUES ('Document Studio', true)
    RETURNING id INTO v_company_id;
  END IF;

  INSERT INTO public.document_studio_profiles (id, email, display_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data ->> 'display_name', NEW.raw_user_meta_data ->> 'full_name', '')
  )
  ON CONFLICT (id) DO NOTHING;

  UPDATE public.document_studio_profiles
  SET email = COALESCE(NEW.email, ''),
      display_name = COALESCE(
        NEW.raw_user_meta_data ->> 'display_name',
        NEW.raw_user_meta_data ->> 'full_name',
        ''
      ),
      updated_at = pg_catalog.now()
  WHERE id = NEW.id;

  INSERT INTO public.company_members (company_id, user_id, role)
  VALUES (v_company_id, NEW.id, 'member');
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.document_studio_handle_auth_signup() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER document_studio_create_pending_profile_after_signup
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.document_studio_handle_auth_signup();

INSERT INTO public.document_studio_profiles (id, email, display_name)
SELECT
  u.id,
  COALESCE(u.email, ''),
  COALESCE(u.raw_user_meta_data ->> 'display_name', u.raw_user_meta_data ->> 'full_name', '')
FROM auth.users AS u
ON CONFLICT (id) DO NOTHING;

DO $bootstrap_existing_auth_users$
DECLARE
  v_first_user_id CONSTANT uuid := '4f7fd646-dfb5-448a-8884-2ff73ea22c77';
  v_company_id uuid;
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(104013, 1);
  PERFORM 1
  FROM auth.users AS u
  WHERE u.id = v_first_user_id
  FOR KEY SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION
      'Cannot bootstrap the initial admin: the configured Auth user was not found. No other user will be assigned admin.';
  END IF;

  SELECT c.id INTO v_company_id
  FROM public.companies AS c
  WHERE c.is_default
  FOR UPDATE;

  IF v_company_id IS NULL THEN
    INSERT INTO public.companies (name, is_default)
    VALUES ('Document Studio', true)
    RETURNING id INTO v_company_id;
  END IF;

  UPDATE public.document_studio_profiles
  SET approval_status = 'approved', updated_at = pg_catalog.now()
  WHERE id = v_first_user_id;

  INSERT INTO public.company_members (company_id, user_id, role)
  SELECT
    v_company_id,
    u.id,
    CASE WHEN u.id = v_first_user_id THEN 'admin' ELSE 'member' END
  FROM auth.users AS u
  ON CONFLICT (user_id) DO NOTHING;

  UPDATE public.invoices
  SET company_id = v_company_id
  WHERE company_id IS NULL;
END;
$bootstrap_existing_auth_users$;
ALTER TABLE public.invoices VALIDATE CONSTRAINT invoices_company_id_required;

CREATE OR REPLACE FUNCTION public.my_company_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT m.company_id
  FROM public.company_members AS m
  JOIN public.document_studio_profiles AS p ON p.id = m.user_id
  WHERE m.user_id = auth.uid()
    AND p.approval_status = 'approved'
  LIMIT 1
$function$;

CREATE OR REPLACE FUNCTION public.is_company_admin(p_company_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.company_members AS m
    JOIN public.document_studio_profiles AS p ON p.id = m.user_id
    WHERE m.company_id = p_company_id
      AND m.user_id = auth.uid()
      AND m.role = 'admin'
      AND p.approval_status = 'approved'
  )
$function$;

CREATE OR REPLACE FUNCTION public.are_company_members(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.company_members AS mine
    JOIN public.document_studio_profiles AS my_profile ON my_profile.id = mine.user_id
    JOIN public.company_members AS theirs ON theirs.company_id = mine.company_id
    JOIN public.document_studio_profiles AS their_profile ON their_profile.id = theirs.user_id
    WHERE mine.user_id = auth.uid()
      AND my_profile.approval_status = 'approved'
      AND theirs.user_id = p_user_id
      AND their_profile.approval_status = 'approved'
  )
$function$;

REVOKE ALL ON FUNCTION public.my_company_id() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_company_admin(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.are_company_members(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_company_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_company_admin(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.are_company_members(uuid) TO authenticated;
GRANT USAGE ON SCHEMA public TO authenticated;

CREATE OR REPLACE FUNCTION public.get_my_access()
RETURNS TABLE (
  approval_status text,
  member_role text,
  company_id uuid
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT
    p.approval_status,
    m.role,
    CASE
      WHEN p.approval_status = 'approved' THEN m.company_id
      ELSE NULL::uuid
    END
  FROM public.document_studio_profiles AS p
  LEFT JOIN public.company_members AS m ON m.user_id = p.id
  WHERE p.id = auth.uid()
$function$;
REVOKE ALL ON FUNCTION public.get_my_access() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_access() TO authenticated;

CREATE OR REPLACE FUNCTION public.get_company_users()
RETURNS TABLE (
  id uuid,
  email text,
  display_name text,
  approval_status text,
  role text,
  created_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_company_id uuid := public.my_company_id();
BEGIN
  IF v_company_id IS NULL THEN
    RAISE EXCEPTION 'An approved company membership is required.' USING ERRCODE = '42501';
  END IF;
  IF public.is_company_admin(v_company_id) THEN
    RETURN QUERY
    SELECT p.id, p.email, p.display_name, p.approval_status, m.role, p.created_at
    FROM public.document_studio_profiles AS p
    LEFT JOIN public.company_members AS m ON m.user_id = p.id AND m.company_id = v_company_id
    ORDER BY p.created_at, p.email;
  ELSE
    RETURN QUERY
    SELECT p.id, p.email, p.display_name, p.approval_status, m.role, p.created_at
    FROM public.company_members AS m
    JOIN public.document_studio_profiles AS p ON p.id = m.user_id
    WHERE m.company_id = v_company_id
      AND p.approval_status = 'approved'
    ORDER BY p.email;
  END IF;
END;
$function$;
REVOKE ALL ON FUNCTION public.get_company_users() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_company_users() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_manage_user(
  p_user_id uuid,
  p_action text,
  p_role text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_company_id uuid := public.my_company_id();
  v_status text;
  v_current_role text;
  v_active_admins integer;
BEGIN
  IF v_company_id IS NULL OR NOT public.is_company_admin(v_company_id) THEN
    RAISE EXCEPTION 'Administrator access is required.' USING ERRCODE = '42501';
  END IF;
  IF p_user_id = auth.uid() THEN
    RAISE EXCEPTION 'Administrators cannot change their own status or role.' USING ERRCODE = '42501';
  END IF;
  SELECT p.approval_status INTO v_status FROM public.document_studio_profiles AS p WHERE p.id = p_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'The requested account does not exist.';
  END IF;

  IF p_action = 'approve' THEN
    IF v_status NOT IN ('pending', 'rejected') THEN
      RAISE EXCEPTION 'Only pending or rejected accounts can be approved.';
    END IF;
    UPDATE public.document_studio_profiles SET approval_status = 'approved', updated_at = pg_catalog.now() WHERE id = p_user_id;
    INSERT INTO public.company_members (company_id, user_id, role)
    VALUES (v_company_id, p_user_id, 'member')
    ON CONFLICT DO NOTHING;
  ELSIF p_action = 'reject' THEN
    IF v_status <> 'pending' THEN
      RAISE EXCEPTION 'Only pending signup requests can be rejected.';
    END IF;
    UPDATE public.document_studio_profiles SET approval_status = 'rejected', updated_at = pg_catalog.now() WHERE id = p_user_id;
    DELETE FROM public.company_members WHERE company_id = v_company_id AND user_id = p_user_id;
  ELSIF p_action = 'suspend' THEN
    IF v_status <> 'approved' THEN
      RAISE EXCEPTION 'Only approved accounts can be suspended.';
    END IF;
    SELECT m.role INTO v_current_role
    FROM public.company_members AS m
    WHERE m.company_id = v_company_id AND m.user_id = p_user_id;
    IF v_current_role = 'admin' THEN
      SELECT pg_catalog.count(*) INTO v_active_admins
      FROM public.company_members AS m
      JOIN public.document_studio_profiles AS p ON p.id = m.user_id
      WHERE m.company_id = v_company_id AND m.role = 'admin' AND p.approval_status = 'approved';
      IF v_active_admins <= 1 THEN
        RAISE EXCEPTION 'The last active administrator cannot be suspended.';
      END IF;
    END IF;
    UPDATE public.document_studio_profiles SET approval_status = 'suspended', updated_at = pg_catalog.now() WHERE id = p_user_id;
  ELSIF p_action = 'reactivate' THEN
    IF v_status <> 'suspended' OR NOT EXISTS (
      SELECT 1 FROM public.company_members WHERE company_id = v_company_id AND user_id = p_user_id
    ) THEN
      RAISE EXCEPTION 'Only suspended company members can be reactivated.';
    END IF;
    UPDATE public.document_studio_profiles SET approval_status = 'approved', updated_at = pg_catalog.now() WHERE id = p_user_id;
  ELSIF p_action = 'set_role' THEN
    IF p_role IS NULL OR p_role NOT IN ('admin', 'member') OR v_status <> 'approved' THEN
      RAISE EXCEPTION 'A valid role can only be set for an approved member.';
    END IF;
    SELECT m.role INTO v_current_role
    FROM public.company_members AS m
    WHERE m.company_id = v_company_id AND m.user_id = p_user_id;
    IF v_current_role IS NULL THEN
      RAISE EXCEPTION 'The account is not a member of this company.';
    END IF;
    IF v_current_role = 'admin' AND p_role = 'member' THEN
      SELECT pg_catalog.count(*) INTO v_active_admins
      FROM public.company_members AS m
      JOIN public.document_studio_profiles AS p ON p.id = m.user_id
      WHERE m.company_id = v_company_id AND m.role = 'admin' AND p.approval_status = 'approved';
      IF v_active_admins <= 1 THEN
        RAISE EXCEPTION 'The last active administrator cannot be demoted.';
      END IF;
    END IF;
    UPDATE public.company_members SET role = p_role
    WHERE company_id = v_company_id AND user_id = p_user_id;
  ELSE
    RAISE EXCEPTION 'Unsupported administrator action.';
  END IF;
END;
$function$;

ALTER FUNCTION public.document_studio_handle_auth_signup() OWNER TO postgres;
ALTER FUNCTION public.my_company_id() OWNER TO postgres;
ALTER FUNCTION public.is_company_admin(uuid) OWNER TO postgres;
ALTER FUNCTION public.are_company_members(uuid) OWNER TO postgres;
ALTER FUNCTION public.get_my_access() OWNER TO postgres;
ALTER FUNCTION public.get_company_users() OWNER TO postgres;
ALTER FUNCTION public.admin_manage_user(uuid, text, text) OWNER TO postgres;

DO $verify_security_definers$
DECLARE
  v_function_count integer;
  v_invalid_function text;
BEGIN
  WITH expected(signature) AS (
    VALUES
      ('public.document_studio_handle_auth_signup()'),
      ('public.my_company_id()'),
      ('public.is_company_admin(uuid)'),
      ('public.are_company_members(uuid)'),
      ('public.get_my_access()'),
      ('public.get_company_users()'),
      ('public.admin_manage_user(uuid,text,text)')
  )
  SELECT pg_catalog.count(*) INTO v_function_count
  FROM expected AS e
  WHERE pg_catalog.to_regprocedure(e.signature) IS NOT NULL;

  IF v_function_count <> 7 THEN
    RAISE EXCEPTION 'Expected all seven SECURITY DEFINER functions to exist.';
  END IF;

  WITH expected(signature) AS (
    VALUES
      ('public.document_studio_handle_auth_signup()'),
      ('public.my_company_id()'),
      ('public.is_company_admin(uuid)'),
      ('public.are_company_members(uuid)'),
      ('public.get_my_access()'),
      ('public.get_company_users()'),
      ('public.admin_manage_user(uuid,text,text)')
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
REVOKE ALL ON FUNCTION public.admin_manage_user(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_manage_user(uuid, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.document_studio_guard_authz_table_writes()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    RAISE EXCEPTION 'Account approval and membership changes must use authorized server functions.'
      USING ERRCODE = '42501';
  END IF;
  IF TG_TABLE_NAME = 'document_studio_profiles' AND TG_OP = 'UPDATE' THEN
    NEW.updated_at := pg_catalog.now();
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.document_studio_guard_authz_table_writes() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER document_studio_profiles_authz_guard
BEFORE INSERT OR UPDATE OR DELETE ON public.document_studio_profiles
FOR EACH ROW EXECUTE FUNCTION public.document_studio_guard_authz_table_writes();
CREATE TRIGGER company_members_authz_guard
BEFORE INSERT OR UPDATE OR DELETE ON public.company_members
FOR EACH ROW EXECUTE FUNCTION public.document_studio_guard_authz_table_writes();

CREATE OR REPLACE FUNCTION public.assign_invoice_company()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
DECLARE
  v_company_id uuid;
BEGIN
  v_company_id := public.my_company_id();
  IF v_company_id IS NULL AND current_user NOT IN ('anon', 'authenticated') THEN
    SELECT id INTO v_company_id FROM public.companies WHERE is_default;
  END IF;
  IF v_company_id IS NULL THEN
    RAISE EXCEPTION 'An approved company membership is required to manage invoices.'
      USING ERRCODE = '42501';
  END IF;
  IF NEW.company_id IS NOT NULL AND NEW.company_id <> v_company_id THEN
    RAISE EXCEPTION 'Invoices cannot be assigned to another company.'
      USING ERRCODE = '42501';
  END IF;
  NEW.company_id := v_company_id;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.assign_invoice_company() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER invoices_assign_company
BEFORE INSERT OR UPDATE OF company_id ON public.invoices
FOR EACH ROW EXECUTE FUNCTION public.assign_invoice_company();

ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_studio_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_members ENABLE ROW LEVEL SECURITY;

DO $replace_invoice_policies$
DECLARE
  v_policy record;
BEGIN
  FOR v_policy IN
    SELECT policyname, tablename
    FROM pg_catalog.pg_policies
    WHERE schemaname = 'public' AND tablename IN ('invoices', 'invoice_items')
  LOOP
    EXECUTE pg_catalog.format('DROP POLICY %I ON public.%I', v_policy.policyname, v_policy.tablename);
  END LOOP;
END;
$replace_invoice_policies$;

CREATE POLICY companies_read_members ON public.companies
FOR SELECT TO authenticated USING (id = public.my_company_id());

CREATE POLICY document_studio_profiles_read_self_colleagues_or_admin ON public.document_studio_profiles
FOR SELECT TO authenticated
USING (
  id = auth.uid()
  OR public.are_company_members(id)
  OR public.is_company_admin(public.my_company_id())
);

CREATE POLICY company_members_read_same_company ON public.company_members
FOR SELECT TO authenticated USING (company_id = public.my_company_id());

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

REVOKE ALL ON public.companies, public.document_studio_profiles, public.company_members FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.companies, public.document_studio_profiles, public.company_members TO authenticated;
-- Fail closed: invoice CRUD stays disabled. Enabling it requires a separate review of
-- authenticated table grants, both tables' RLS policies, and the company-aware save RPC.
REVOKE ALL ON public.invoices, public.invoice_items FROM PUBLIC, anon, authenticated;

DO $lock_legacy_invoice_rpc$
DECLARE
  v_function record;
BEGIN
  FOR v_function IN
    SELECT p.oid::pg_catalog.regprocedure AS signature
    FROM pg_catalog.pg_proc AS p
    JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'save_invoice'
  LOOP
    EXECUTE pg_catalog.format(
      'REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated',
      v_function.signature
    );
  END LOOP;
END;
$lock_legacy_invoice_rpc$;

NOTIFY pgrst, 'reload schema';
COMMIT;
