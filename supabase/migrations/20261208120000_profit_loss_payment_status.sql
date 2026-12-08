BEGIN;

DO $migration_check$
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'Apply this migration as the Supabase postgres role.';
  END IF;
  IF pg_catalog.to_regclass('public.profit_loss_records') IS NULL THEN
    RAISE EXCEPTION 'The Profit & Loss records table must exist before adding payment status.';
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
  ADD COLUMN payment_status text NOT NULL DEFAULT 'unpaid'
  CHECK (payment_status IN ('paid', 'unpaid', 'processing'));

CREATE OR REPLACE FUNCTION public.save_profit_loss_record(p_record jsonb, p_cost_items jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_company_id uuid := public.my_company_id();
  v_record_id uuid;
  v_linked_invoice_id uuid;
  v_invoice_amount numeric(14, 2);
  v_invoice_date date;
  v_customer_name text;
  v_customer_trn text;
  v_invoice_number text;
  v_payment_status text;
  v_item jsonb;
  v_source_item_id uuid;
  v_label text;
  v_amount numeric(14, 2);
  v_line_number integer;
BEGIN
  IF auth.uid() IS NULL OR v_company_id IS NULL THEN
    RAISE EXCEPTION 'An approved company membership is required to manage Profit & Loss records.'
      USING ERRCODE = '42501';
  END IF;
  IF pg_catalog.jsonb_typeof(p_record) IS DISTINCT FROM 'object'
     OR pg_catalog.jsonb_typeof(p_cost_items) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'A record object and cost-items array are required.'
      USING ERRCODE = '22023';
  END IF;

  v_customer_name := pg_catalog.btrim(COALESCE(p_record ->> 'customer_name', ''));
  v_customer_trn := pg_catalog.btrim(COALESCE(p_record ->> 'customer_trn', ''));
  v_invoice_number := pg_catalog.btrim(COALESCE(p_record ->> 'invoice_number', ''));
  v_payment_status := COALESCE(NULLIF(p_record ->> 'payment_status', ''), 'unpaid');
  IF v_payment_status NOT IN ('paid', 'unpaid', 'processing') THEN
    RAISE EXCEPTION 'Payment status must be paid, unpaid, or processing.'
      USING ERRCODE = '22023';
  END IF;
  IF v_customer_name = '' OR v_invoice_number = ''
     OR COALESCE(p_record ->> 'invoice_date', '') = ''
     OR COALESCE(p_record ->> 'invoice_amount', '') = '' THEN
    RAISE EXCEPTION 'Customer, invoice number, invoice date, and invoice amount are required.'
      USING ERRCODE = '22023';
  END IF;

  v_invoice_date := (p_record ->> 'invoice_date')::date;
  v_invoice_amount := (p_record ->> 'invoice_amount')::numeric;
  IF v_invoice_amount < 0 OR v_invoice_amount::text IN ('NaN', 'Infinity', '-Infinity') THEN
    RAISE EXCEPTION 'Invoice amount must not be negative.' USING ERRCODE = '22023';
  END IF;
  v_linked_invoice_id := NULLIF(p_record ->> 'linked_invoice_id', '')::uuid;
  v_record_id := NULLIF(p_record ->> 'id', '')::uuid;

  IF v_linked_invoice_id IS NOT NULL THEN
    PERFORM 1
    FROM public.invoices AS i
    WHERE i.id = v_linked_invoice_id
      AND i.company_id = v_company_id
      AND i.status = 'finalized'
      AND i.deleted_at IS NULL
    FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'A linked invoice must be active and finalized in your company.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  IF v_record_id IS NULL THEN
    INSERT INTO public.profit_loss_records (
      customer_name, customer_trn, invoice_number, po_number,
      invoice_date, invoice_amount, linked_invoice_id, payment_status
    )
    VALUES (
      v_customer_name, v_customer_trn, v_invoice_number,
      COALESCE(p_record ->> 'po_number', ''), v_invoice_date,
      v_invoice_amount, v_linked_invoice_id, v_payment_status
    )
    RETURNING id INTO v_record_id;
  ELSE
    UPDATE public.profit_loss_records
    SET customer_name = v_customer_name,
        customer_trn = v_customer_trn,
        invoice_number = v_invoice_number,
        po_number = COALESCE(p_record ->> 'po_number', ''),
        invoice_date = v_invoice_date,
        invoice_amount = v_invoice_amount,
        linked_invoice_id = v_linked_invoice_id,
        payment_status = v_payment_status
    WHERE id = v_record_id AND company_id = v_company_id
    RETURNING id INTO v_record_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'The Profit & Loss record was not found in your company.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  DELETE FROM public.profit_loss_cost_items
  WHERE record_id = v_record_id
    AND source_invoice_item_id IS NULL;

  SELECT COALESCE(pg_catalog.max(c.line_number) + 1, 0)
  INTO v_line_number
  FROM public.profit_loss_cost_items AS c
  WHERE c.record_id = v_record_id;

  FOR v_item IN SELECT value FROM pg_catalog.jsonb_array_elements(p_cost_items)
  LOOP
    IF pg_catalog.jsonb_typeof(v_item) IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION 'Each cost item must be an object.' USING ERRCODE = '22023';
    END IF;

    v_source_item_id := NULLIF(v_item ->> 'source_invoice_item_id', '')::uuid;
    IF v_source_item_id IS NOT NULL AND EXISTS (
      SELECT 1
      FROM public.profit_loss_cost_items AS c
      WHERE c.record_id = v_record_id
        AND c.source_invoice_item_id = v_source_item_id
    ) THEN
      CONTINUE;
    END IF;

    v_label := NULLIF(pg_catalog.btrim(COALESCE(v_item ->> 'label', '')), '');
    v_label := COALESCE(v_label, pg_catalog.format('Cost %s', v_line_number + 1));
    v_amount := COALESCE(NULLIF(v_item ->> 'amount', '')::numeric, 0);
    IF v_amount < 0 OR v_amount::text IN ('NaN', 'Infinity', '-Infinity') THEN
      RAISE EXCEPTION 'Cost amounts must not be negative.' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.profit_loss_cost_items (
      record_id, label, amount, line_number
    )
    VALUES (v_record_id, v_label, v_amount, v_line_number);
    v_line_number := v_line_number + 1;
  END LOOP;

  IF v_linked_invoice_id IS NULL THEN
    UPDATE public.profit_loss_cost_items
    SET source_invoice_item_id = NULL
    WHERE record_id = v_record_id
      AND source_invoice_item_id IS NOT NULL;
  ELSE
    PERFORM public.refresh_invoice_financial_costs(v_linked_invoice_id);
  END IF;
  RETURN v_record_id;
END;
$function$;
ALTER FUNCTION public.save_profit_loss_record(jsonb, jsonb) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.save_profit_loss_record(jsonb, jsonb)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.save_profit_loss_record(jsonb, jsonb) TO authenticated;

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

COMMIT;
