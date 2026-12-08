BEGIN;

DO $preflight$
BEGIN
  IF pg_catalog.to_regclass('public.companies') IS NULL
     OR pg_catalog.to_regclass('public.company_members') IS NULL
     OR pg_catalog.to_regclass('public.document_studio_profiles') IS NULL
     OR pg_catalog.to_regprocedure('public.my_company_id()') IS NULL THEN
    RAISE EXCEPTION
      'Daily task sheets require the existing company membership schema and authorization helpers.';
  END IF;
END;
$preflight$;

CREATE TABLE public.daily_task_sheets (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.my_company_id()
    REFERENCES public.companies (id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT 'Sheet 1'
    CHECK (pg_catalog.length(pg_catalog.btrim(name)) BETWEEN 1 AND 64),
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
  row_count integer NOT NULL DEFAULT 50 CHECK (row_count BETWEEN 1 AND 500),
  column_count integer NOT NULL DEFAULT 20 CHECK (column_count BETWEEN 1 AND 52),
  cells jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (
      pg_catalog.jsonb_typeof(cells) = 'object'
      AND pg_catalog.pg_column_size(cells) <= 1048576
    ),
  created_by uuid DEFAULT auth.uid()
    REFERENCES public.document_studio_profiles (id) ON DELETE SET NULL,
  updated_by uuid DEFAULT auth.uid()
    REFERENCES public.document_studio_profiles (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX daily_task_sheets_company_position_idx
  ON public.daily_task_sheets (company_id, position, created_at, id);

CREATE FUNCTION public.daily_task_sheets_set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.created_by IS DISTINCT FROM auth.uid()
       OR NEW.updated_by IS DISTINCT FROM auth.uid() THEN
      RAISE EXCEPTION 'A task sheet must be created by the signed-in user.';
    END IF;
  ELSE
    IF NEW.company_id IS DISTINCT FROM OLD.company_id
       OR NEW.created_by IS DISTINCT FROM OLD.created_by THEN
      RAISE EXCEPTION 'A task sheet cannot be moved to another company or have its creator changed.';
    END IF;
  END IF;
  NEW.updated_by := auth.uid();
  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$function$;
ALTER FUNCTION public.daily_task_sheets_set_updated_at() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.daily_task_sheets_set_updated_at() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER daily_task_sheets_set_updated_at
BEFORE INSERT OR UPDATE ON public.daily_task_sheets
FOR EACH ROW
EXECUTE FUNCTION public.daily_task_sheets_set_updated_at();

ALTER TABLE public.daily_task_sheets ENABLE ROW LEVEL SECURITY;

CREATE POLICY daily_task_sheets_company_select ON public.daily_task_sheets
FOR SELECT TO authenticated
USING (company_id = public.my_company_id());

CREATE POLICY daily_task_sheets_company_insert ON public.daily_task_sheets
FOR INSERT TO authenticated
WITH CHECK (
  company_id = public.my_company_id()
  AND created_by = auth.uid()
  AND updated_by = auth.uid()
);

CREATE POLICY daily_task_sheets_company_update ON public.daily_task_sheets
FOR UPDATE TO authenticated
USING (company_id = public.my_company_id())
WITH CHECK (
  company_id = public.my_company_id()
  AND updated_by = auth.uid()
);

CREATE POLICY daily_task_sheets_company_delete ON public.daily_task_sheets
FOR DELETE TO authenticated
USING (company_id = public.my_company_id());

REVOKE ALL PRIVILEGES ON TABLE public.daily_task_sheets FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.daily_task_sheets TO authenticated;

DO $realtime_publication$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_publication
    WHERE pubname = 'supabase_realtime'
  ) THEN
    RAISE EXCEPTION 'The supabase_realtime publication is required for daily task sheets.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'daily_task_sheets'
  ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.daily_task_sheets';
  END IF;
END;
$realtime_publication$;

NOTIFY pgrst, 'reload schema';
COMMIT;
