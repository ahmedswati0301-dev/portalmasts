BEGIN;

DO $preflight$
BEGIN
  IF pg_catalog.to_regclass('public.daily_tasks') IS NULL
     OR pg_catalog.to_regclass('public.company_members') IS NULL
     OR pg_catalog.to_regclass('public.document_studio_profiles') IS NULL
     OR pg_catalog.to_regprocedure('public.my_company_id()') IS NULL THEN
    RAISE EXCEPTION
      'Daily task notifications require the existing daily task and company membership schema.';
  END IF;
END;
$preflight$;

CREATE TABLE public.daily_task_notifications (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  company_id uuid NOT NULL
    REFERENCES public.companies (id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL
    REFERENCES public.document_studio_profiles (id) ON DELETE CASCADE,
  task_id uuid
    REFERENCES public.daily_tasks (id) ON DELETE SET NULL,
  task_title text NOT NULL CHECK (pg_catalog.length(task_title) BETWEEN 1 AND 200),
  task_date date NOT NULL,
  created_by uuid
    REFERENCES public.document_studio_profiles (id) ON DELETE SET NULL,
  created_by_name text NOT NULL CHECK (pg_catalog.length(created_by_name) <= 200),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  read_at timestamptz,
  CONSTRAINT daily_task_notifications_task_recipient_key UNIQUE (task_id, recipient_id)
);

CREATE INDEX daily_task_notifications_recipient_created_idx
  ON public.daily_task_notifications (recipient_id, created_at DESC);

ALTER TABLE public.daily_task_notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY daily_task_notifications_recipient_select ON public.daily_task_notifications
FOR SELECT TO authenticated
USING (
  recipient_id = auth.uid()
  AND company_id = public.my_company_id()
);

CREATE POLICY daily_task_notifications_recipient_update ON public.daily_task_notifications
FOR UPDATE TO authenticated
USING (
  recipient_id = auth.uid()
  AND company_id = public.my_company_id()
)
WITH CHECK (
  recipient_id = auth.uid()
  AND company_id = public.my_company_id()
);

REVOKE ALL PRIVILEGES ON TABLE public.daily_task_notifications FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE (read_at) ON TABLE public.daily_task_notifications TO authenticated;

CREATE FUNCTION public.create_daily_task_notifications()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  INSERT INTO public.daily_task_notifications (
    company_id,
    recipient_id,
    task_id,
    task_title,
    task_date,
    created_by,
    created_by_name
  )
  SELECT
    NEW.company_id,
    member.user_id,
    NEW.id,
    NEW.title,
    NEW.task_date,
    NEW.created_by,
    COALESCE(
      NULLIF(pg_catalog.left(pg_catalog.btrim(profile.display_name), 200), ''),
      pg_catalog.left(profile.email, 200),
      'A teammate'
    )
  FROM public.company_members AS member
  LEFT JOIN public.document_studio_profiles AS profile
    ON profile.id = NEW.created_by
  WHERE member.company_id = NEW.company_id
  ON CONFLICT (task_id, recipient_id) DO NOTHING;

  RETURN NEW;
END;
$function$;

ALTER FUNCTION public.create_daily_task_notifications() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.create_daily_task_notifications() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER daily_task_notifications_after_insert
AFTER INSERT ON public.daily_tasks
FOR EACH ROW
EXECUTE FUNCTION public.create_daily_task_notifications();

DO $realtime_publication$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_publication
    WHERE pubname = 'supabase_realtime'
  ) THEN
    RAISE EXCEPTION 'The supabase_realtime publication is required for daily task notifications.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'daily_task_notifications'
  ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.daily_task_notifications';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'daily_tasks'
  ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.daily_tasks';
  END IF;
END;
$realtime_publication$;

NOTIFY pgrst, 'reload schema';
COMMIT;
