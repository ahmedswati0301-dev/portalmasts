BEGIN;

DO $migration_check$
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'Apply this migration as the Supabase postgres role.';
  END IF;
  IF pg_catalog.to_regclass('public.profit_loss_records') IS NULL THEN
    RAISE EXCEPTION 'The Profit & Loss records table must exist before installing its status RPC.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'profit_loss_records'
      AND column_name = 'payment_status'
  ) THEN
    RAISE EXCEPTION 'Apply the payment-status column migration before installing its status RPC.';
  END IF;
  IF NOT (
    SELECT relrowsecurity FROM pg_catalog.pg_class
    WHERE oid = 'public.profit_loss_records'::pg_catalog.regclass
  ) THEN
    RAISE EXCEPTION 'RLS must remain enabled on the Profit & Loss records table.';
  END IF;
END;
$migration_check$;

CREATE OR REPLACE FUNCTION public.update_profit_loss_payment_status(
  p_record_id uuid,
  p_payment_status text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_company_id uuid := public.my_company_id();
BEGIN
  IF auth.uid() IS NULL OR v_company_id IS NULL THEN
    RAISE EXCEPTION 'An approved company membership is required to manage Profit & Loss records.'
      USING ERRCODE = '42501';
  END IF;
  IF p_payment_status IS NULL
     OR p_payment_status NOT IN ('paid', 'unpaid', 'processing') THEN
    RAISE EXCEPTION 'Payment status must be paid, unpaid, or processing.'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.profit_loss_records
  SET payment_status = p_payment_status
  WHERE id = p_record_id AND company_id = v_company_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'The Profit & Loss record was not found in your company.'
      USING ERRCODE = '42501';
  END IF;
END;
$function$;
ALTER FUNCTION public.update_profit_loss_payment_status(uuid, text) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.update_profit_loss_payment_status(uuid, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_profit_loss_payment_status(uuid, text) TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
