BEGIN;

DO $migration_check$
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'Apply this migration as the Supabase postgres role.';
  END IF;
  IF pg_catalog.to_regclass('public.profit_loss_records') IS NULL
     OR pg_catalog.to_regclass('public.profit_loss_cost_items') IS NULL THEN
    RAISE EXCEPTION
      'Profit & Loss tables must be created by the earlier ledger migration before this compatibility check.';
  END IF;
  IF NOT (
    SELECT relrowsecurity FROM pg_catalog.pg_class
    WHERE oid = 'public.profit_loss_records'::pg_catalog.regclass
  ) OR NOT (
    SELECT relrowsecurity FROM pg_catalog.pg_class
    WHERE oid = 'public.profit_loss_cost_items'::pg_catalog.regclass
  ) THEN
    RAISE EXCEPTION 'RLS must remain enabled on both Profit & Loss tables.';
  END IF;
END;
$migration_check$;

COMMIT;
