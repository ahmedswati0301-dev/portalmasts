BEGIN;

DO $migration_check$
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION
      'Apply this migration as the Supabase postgres role so SECURITY DEFINER functions have the expected owner.';
  END IF;
  IF pg_catalog.to_regclass('public.companies') IS NULL
     OR pg_catalog.to_regclass('public.document_studio_profiles') IS NULL
     OR pg_catalog.to_regclass('public.company_members') IS NULL
     OR pg_catalog.to_regprocedure('public.my_company_id()') IS NULL
     OR pg_catalog.to_regprocedure('public.get_my_access()') IS NULL THEN
    RAISE EXCEPTION 'Apply 20261204000000_company_auth_approval.sql first.';
  END IF;
END;
$migration_check$;

CREATE OR REPLACE FUNCTION public.save_invoice(
  p_invoice jsonb,
  p_items jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_company_id uuid := public.my_company_id();
  v_invoice_id uuid;
  v_existing_company_id uuid;
  v_item jsonb;
BEGIN
  IF v_company_id IS NULL THEN
    RAISE EXCEPTION 'An approved company membership is required to manage invoices.'
      USING ERRCODE = '42501';
  END IF;
  IF p_invoice IS NULL OR pg_catalog.jsonb_typeof(p_invoice) <> 'object' THEN
    RAISE EXCEPTION 'p_invoice must be a JSON object.';
  END IF;
  IF p_items IS NULL OR pg_catalog.jsonb_typeof(p_items) <> 'array' THEN
    RAISE EXCEPTION 'p_items must be a JSON array.';
  END IF;

  v_invoice_id := NULLIF(p_invoice ->> 'id', '')::uuid;
  IF v_invoice_id IS NULL THEN
    v_invoice_id := pg_catalog.gen_random_uuid();
  END IF;

  SELECT i.company_id INTO v_existing_company_id
  FROM public.invoices AS i
  WHERE i.id = v_invoice_id;

  IF v_existing_company_id IS NOT NULL AND v_existing_company_id <> v_company_id THEN
    RAISE EXCEPTION 'Invoices cannot be changed across companies.'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.invoices (
    id, owner_id, company_id, invoice_number, invoice_date, due_date,
    customer_name, customer_address, customer_trn, customer_contact,
    customer_phone, customer_email, po_reference, reference, payment_terms,
    currency, subtotal, vat_rate, vat_amount, grand_total, total_cost,
    total_profit, status, notes
  )
  VALUES (
    v_invoice_id,
    auth.uid(),
    v_company_id,
    pg_catalog.btrim(p_invoice ->> 'invoice_number'),
    (p_invoice ->> 'invoice_date')::date,
    NULLIF(p_invoice ->> 'due_date', '')::date,
    p_invoice ->> 'customer_name',
    p_invoice ->> 'customer_address',
    NULLIF(p_invoice ->> 'customer_trn', ''),
    NULLIF(p_invoice ->> 'customer_contact', ''),
    NULLIF(p_invoice ->> 'customer_phone', ''),
    NULLIF(p_invoice ->> 'customer_email', ''),
    NULLIF(p_invoice ->> 'po_reference', ''),
    NULLIF(p_invoice ->> 'reference', ''),
    NULLIF(p_invoice ->> 'payment_terms', ''),
    COALESCE(NULLIF(p_invoice ->> 'currency', ''), 'AED'),
    (p_invoice ->> 'subtotal')::numeric,
    COALESCE((p_invoice ->> 'vat_rate')::numeric, 0),
    (p_invoice ->> 'vat_amount')::numeric,
    (p_invoice ->> 'grand_total')::numeric,
    COALESCE((p_invoice ->> 'total_cost')::numeric, 0),
    (p_invoice ->> 'total_profit')::numeric,
    COALESCE(NULLIF(p_invoice ->> 'status', ''), 'finalized'),
    NULLIF(p_invoice ->> 'notes', '')
  )
  ON CONFLICT (id) DO UPDATE SET
    owner_id = auth.uid(),
    company_id = v_company_id,
    invoice_number = EXCLUDED.invoice_number,
    invoice_date = EXCLUDED.invoice_date,
    due_date = EXCLUDED.due_date,
    customer_name = EXCLUDED.customer_name,
    customer_address = EXCLUDED.customer_address,
    customer_trn = EXCLUDED.customer_trn,
    customer_contact = EXCLUDED.customer_contact,
    customer_phone = EXCLUDED.customer_phone,
    customer_email = EXCLUDED.customer_email,
    po_reference = EXCLUDED.po_reference,
    reference = EXCLUDED.reference,
    payment_terms = EXCLUDED.payment_terms,
    currency = EXCLUDED.currency,
    subtotal = EXCLUDED.subtotal,
    vat_rate = EXCLUDED.vat_rate,
    vat_amount = EXCLUDED.vat_amount,
    grand_total = EXCLUDED.grand_total,
    total_cost = EXCLUDED.total_cost,
    total_profit = EXCLUDED.total_profit,
    status = EXCLUDED.status,
    notes = EXCLUDED.notes,
    updated_at = pg_catalog.now();

  DELETE FROM public.invoice_items
  WHERE invoice_id = v_invoice_id;

  FOR v_item IN SELECT pg_catalog.jsonb_array_elements(p_items)
  LOOP
    INSERT INTO public.invoice_items (
      id, invoice_id, item_code, description, quantity, uom,
      unit_price, unit_cost, vat_rate, line_total
    )
    VALUES (
      COALESCE(NULLIF(v_item ->> 'id', '')::uuid, pg_catalog.gen_random_uuid()),
      v_invoice_id,
      NULLIF(v_item ->> 'item_code', ''),
      v_item ->> 'description',
      (v_item ->> 'quantity')::numeric,
      COALESCE(NULLIF(v_item ->> 'uom', ''), 'ea'),
      (v_item ->> 'unit_price')::numeric,
      NULLIF(v_item ->> 'unit_cost', '')::numeric,
      COALESCE((v_item ->> 'vat_rate')::numeric, 0),
      (v_item ->> 'line_total')::numeric
    );
  END LOOP;

  RETURN v_invoice_id;
END;
$function$;

ALTER FUNCTION public.save_invoice(jsonb, jsonb) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.save_invoice(jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_invoice(jsonb, jsonb) TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE
ON public.invoices, public.invoice_items
TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
