BEGIN;

DO $migration_check$
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'Apply this migration as the Supabase postgres role.';
  END IF;
  IF pg_catalog.to_regclass('public.profit_loss_records') IS NULL THEN
    RAISE EXCEPTION 'The Profit & Loss records table must exist before adding the badge timestamp.';
  END IF;
  IF NOT (
    SELECT relrowsecurity FROM pg_catalog.pg_class
    WHERE oid = 'public.profit_loss_records'::pg_catalog.regclass
  ) THEN
    RAISE EXCEPTION 'RLS must remain enabled on the Profit & Loss records table.';
  END IF;
END;
$migration_check$;

ALTER TABLE public.profit_loss_records
  ADD COLUMN newly_added_at timestamptz;

ALTER TABLE public.profit_loss_records
  ALTER COLUMN newly_added_at SET DEFAULT pg_catalog.now();

COMMIT;
