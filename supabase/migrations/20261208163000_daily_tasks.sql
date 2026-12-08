BEGIN;

DO $preflight$
BEGIN
  IF pg_catalog.to_regclass('public.companies') IS NULL
     OR pg_catalog.to_regclass('public.company_members') IS NULL
     OR pg_catalog.to_regclass('public.document_studio_profiles') IS NULL
     OR pg_catalog.to_regprocedure('public.my_company_id()') IS NULL
     OR pg_catalog.to_regprocedure('public.is_company_admin(uuid)') IS NULL THEN
    RAISE EXCEPTION
      'Daily Tasks requires the existing company membership schema and authorization helpers.';
  END IF;
END;
$preflight$;

CREATE TABLE public.daily_tasks (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.my_company_id()
    REFERENCES public.companies (id) ON DELETE RESTRICT,
  title text NOT NULL CHECK (pg_catalog.length(pg_catalog.btrim(title)) BETWEEN 1 AND 200),
  description text NOT NULL DEFAULT '' CHECK (pg_catalog.length(description) <= 4000),
  task_date date NOT NULL DEFAULT CURRENT_DATE,
  due_date date,
  priority text NOT NULL DEFAULT 'normal'
    CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  status text NOT NULL DEFAULT 'todo'
    CHECK (status IN ('todo', 'in_progress', 'done')),
  assigned_to uuid REFERENCES public.document_studio_profiles (id) ON DELETE SET NULL,
  created_by uuid DEFAULT auth.uid()
    REFERENCES public.document_studio_profiles (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT daily_tasks_due_date_check CHECK (due_date IS NULL OR due_date >= task_date)
);

CREATE INDEX daily_tasks_company_date_status_idx
  ON public.daily_tasks (company_id, task_date, status);
CREATE INDEX daily_tasks_company_assignee_date_idx
  ON public.daily_tasks (company_id, assigned_to, task_date)
  WHERE assigned_to IS NOT NULL;

CREATE FUNCTION public.daily_tasks_set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.assigned_to IS NOT NULL AND NOT EXISTS (
      SELECT 1
      FROM public.company_members AS member
      WHERE member.company_id = NEW.company_id
        AND member.user_id = NEW.assigned_to
    ) THEN
      RAISE EXCEPTION 'Tasks can only be assigned to an approved member of this company.';
    END IF;
  ELSE
    IF NEW.company_id IS DISTINCT FROM OLD.company_id
       OR NEW.created_by IS DISTINCT FROM OLD.created_by THEN
      RAISE EXCEPTION 'A task cannot be moved to another company or have its creator changed.';
    END IF;
    IF NEW.assigned_to IS DISTINCT FROM OLD.assigned_to
       AND NEW.assigned_to IS NOT NULL
       AND NOT EXISTS (
         SELECT 1
         FROM public.company_members AS member
         WHERE member.company_id = NEW.company_id
           AND member.user_id = NEW.assigned_to
       ) THEN
      RAISE EXCEPTION 'Tasks can only be assigned to an approved member of this company.';
    END IF;
  END IF;
  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$function$;
ALTER FUNCTION public.daily_tasks_set_updated_at() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.daily_tasks_set_updated_at() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER daily_tasks_set_updated_at
BEFORE INSERT OR UPDATE ON public.daily_tasks
FOR EACH ROW
EXECUTE FUNCTION public.daily_tasks_set_updated_at();

ALTER TABLE public.daily_tasks ENABLE ROW LEVEL SECURITY;

CREATE POLICY daily_tasks_company_select ON public.daily_tasks
FOR SELECT TO authenticated
USING (company_id = public.my_company_id());

CREATE POLICY daily_tasks_company_insert ON public.daily_tasks
FOR INSERT TO authenticated
WITH CHECK (
  company_id = public.my_company_id()
  AND created_by = auth.uid()
  AND (
    assigned_to IS NULL
    OR EXISTS (
      SELECT 1
      FROM public.company_members AS member
      WHERE member.company_id = public.my_company_id()
        AND member.user_id = daily_tasks.assigned_to
    )
  )
);

CREATE POLICY daily_tasks_company_update ON public.daily_tasks
FOR UPDATE TO authenticated
USING (company_id = public.my_company_id())
WITH CHECK (company_id = public.my_company_id());

CREATE POLICY daily_tasks_creator_or_admin_delete ON public.daily_tasks
FOR DELETE TO authenticated
USING (
  company_id = public.my_company_id()
  AND (
    created_by = auth.uid()
    OR public.is_company_admin(public.my_company_id())
  )
);

REVOKE ALL PRIVILEGES ON TABLE public.daily_tasks FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.daily_tasks TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
