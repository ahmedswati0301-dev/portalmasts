BEGIN;

DO $migration_preflight$
BEGIN
  IF pg_catalog.to_regclass('public.daily_tasks') IS NULL THEN
    RAISE EXCEPTION
      'Apply the daily_tasks table migration before installing its retention schedule.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_available_extensions
    WHERE name = 'pg_cron'
  ) THEN
    RAISE EXCEPTION
      'The pg_cron extension is not available in this Supabase project.';
  END IF;
END;
$migration_preflight$;

CREATE EXTENSION IF NOT EXISTS pg_cron;

DELETE FROM public.daily_tasks
WHERE created_at < pg_catalog.now() - INTERVAL '7 days';

DO $schedule$
BEGIN
  PERFORM cron.schedule(
    'delete-expired-daily-tasks',
    '0 0 * * *',
    $job$
      DELETE FROM public.daily_tasks
      WHERE created_at < pg_catalog.now() - INTERVAL '7 days';
    $job$
  );
END;
$schedule$;

COMMIT;
