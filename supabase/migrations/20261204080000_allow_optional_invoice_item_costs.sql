CREATE OR REPLACE FUNCTION public.save_invoice(p_invoice jsonb, p_items jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_company_id uuid := public.my_company_id();
  v_invoice_id uuid;
  v_existing_company_id uuid;
  v_existing_number text;
  v_existing_total_cost numeric;
  v_invoice_number text;
  v_number_parts text[];
  v_prefix text;
  v_requested_serial bigint;
  v_serial bigint;
  v_last_serial bigint;
  v_padding_width integer;
  v_item jsonb;
  v_item_id uuid;
  v_quantity numeric;
  v_price numeric;
  v_unit_cost numeric;
  v_line_total numeric;
  v_subtotal numeric := 0;
  v_total_cost numeric := 0;
  v_has_missing_cost boolean := false;
  v_vat_rate numeric;
  v_vat_amount numeric;
  v_grand_total numeric;
  v_invoice_date date;
  v_customer_name text;
  v_customer_address text;
  v_status text;
BEGIN
  IF auth.uid() IS NULL OR v_company_id IS NULL THEN
    RAISE EXCEPTION 'An approved company membership is required to manage invoices.'
      USING ERRCODE = '42501';
  END IF;
  IF pg_catalog.jsonb_typeof(p_invoice) IS DISTINCT FROM 'object'
     OR pg_catalog.jsonb_typeof(p_items) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'p_invoice must be an object and p_items must be an array.'
      USING ERRCODE = '22023';
  END IF;
  IF COALESCE(NULLIF(p_invoice ->> 'discount', '')::numeric, 0) <> 0 THEN
    RAISE EXCEPTION
      'Cannot save a non-zero discount: public.invoices has no discount column or supported discount calculation.'
      USING ERRCODE = '22023';
  END IF;

  v_invoice_id := NULLIF(p_invoice ->> 'id', '')::uuid;
  IF v_invoice_id IS NULL THEN
    v_invoice_id := pg_catalog.gen_random_uuid();
  END IF;

  SELECT i.company_id, i.invoice_number, i.total_cost
  INTO v_existing_company_id, v_existing_number, v_existing_total_cost
  FROM public.invoices AS i
  WHERE i.id = v_invoice_id
  FOR UPDATE;

  IF FOUND AND v_existing_company_id IS DISTINCT FROM v_company_id THEN
    RAISE EXCEPTION 'Invoices cannot be changed across companies.'
      USING ERRCODE = '42501';
  END IF;

  IF FOUND THEN
    v_invoice_number := v_existing_number;
    IF NULLIF(COALESCE(p_invoice ->> 'invoice_number', p_invoice ->> 'number'), '')
       IS DISTINCT FROM v_existing_number THEN
      RAISE EXCEPTION 'An existing invoice number cannot be changed.'
        USING ERRCODE = '22023';
    END IF;
  ELSE
    v_invoice_number := NULLIF(
      pg_catalog.btrim(COALESCE(p_invoice ->> 'invoice_number', p_invoice ->> 'number', '')),
      ''
    );
    v_number_parts := pg_catalog.regexp_match(v_invoice_number, '^(.*?)([0-9]+)$');
    IF v_number_parts IS NULL THEN
      RAISE EXCEPTION 'A new invoice number must end with a numeric serial.'
        USING ERRCODE = '22023';
    END IF;
    v_prefix := v_number_parts[1];
    v_requested_serial := v_number_parts[2]::bigint;
    v_padding_width := pg_catalog.length(v_number_parts[2]);

    INSERT INTO public.doc_sequences (
      company_id, doc_type, prefix, last_serial, padding_width
    )
    VALUES (v_company_id, 'tax_invoice', v_prefix, 0, v_padding_width)
    ON CONFLICT (company_id, doc_type, prefix) DO NOTHING;

    SELECT s.last_serial, s.padding_width
    INTO v_last_serial, v_padding_width
    FROM public.doc_sequences AS s
    WHERE s.company_id = v_company_id
      AND s.doc_type = 'tax_invoice'
      AND s.prefix = v_prefix
    FOR UPDATE;

    v_serial := GREATEST(v_last_serial + 1, v_requested_serial);
    LOOP
      v_invoice_number := v_prefix
        || pg_catalog.lpad(
          v_serial::text,
          GREATEST(v_padding_width, pg_catalog.length(v_serial::text)),
          '0'
        );
      EXIT WHEN NOT EXISTS (
        SELECT 1
        FROM public.serial_registry AS r
        WHERE r.company_id = v_company_id
          AND r.doc_type = 'tax_invoice'
          AND pg_catalog.lower(r.invoice_number) = pg_catalog.lower(v_invoice_number)
      );
      v_serial := v_serial + 1;
    END LOOP;

    PERFORM public.update_doc_sequence(
      v_prefix,
      v_serial,
      GREATEST(v_padding_width, pg_catalog.length(v_serial::text))
    );
  END IF;

  v_invoice_date := COALESCE(p_invoice ->> 'date', p_invoice ->> 'invoice_date')::date;
  v_customer_name := pg_catalog.btrim(COALESCE(
    p_invoice #>> '{customer,name}',
    p_invoice ->> 'customer_name',
    ''
  ));
  v_customer_address := COALESCE(
    p_invoice #>> '{customer,address}',
    p_invoice ->> 'customer_address',
    ''
  );
  v_vat_rate := COALESCE(
    NULLIF(COALESCE(p_invoice ->> 'vatRate', p_invoice ->> 'vat_rate'), '')::numeric,
    0
  );
  v_status := COALESCE(NULLIF(p_invoice ->> 'status', ''), 'finalized');

  IF v_invoice_date IS NULL OR v_customer_name = '' THEN
    RAISE EXCEPTION 'Invoice date and customer name are required.' USING ERRCODE = '22023';
  END IF;
  IF v_vat_rate < 0 OR v_vat_rate > 100 THEN
    RAISE EXCEPTION 'VAT rate must be between 0 and 100.' USING ERRCODE = '22023';
  END IF;
  IF v_status NOT IN ('draft', 'finalized', 'cancelled') THEN
    RAISE EXCEPTION 'Invoice status is invalid.' USING ERRCODE = '22023';
  END IF;

  FOR v_item IN SELECT value FROM pg_catalog.jsonb_array_elements(p_items)
  LOOP
    IF pg_catalog.jsonb_typeof(v_item) IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION 'Each invoice item must be an object.' USING ERRCODE = '22023';
    END IF;
    v_quantity := COALESCE(
      NULLIF(v_item ->> 'qty', '')::numeric,
      NULLIF(v_item ->> 'quantity', '')::numeric
    );
    v_price := COALESCE(
      NULLIF(v_item ->> 'price', '')::numeric,
      NULLIF(v_item ->> 'unit_price', '')::numeric
    );
    v_unit_cost := NULLIF(
      COALESCE(v_item ->> 'unitCost', v_item ->> 'unit_cost', ''),
      ''
    )::numeric;
    IF v_unit_cost IS NULL THEN
      v_has_missing_cost := true;
    END IF;
    IF v_quantity IS NULL OR v_quantity < 0
       OR v_quantity::text IN ('NaN', 'Infinity', '-Infinity')
       OR v_price IS NULL OR v_price < 0
       OR v_price::text IN ('NaN', 'Infinity', '-Infinity')
       OR (v_unit_cost IS NOT NULL AND (
         v_unit_cost < 0 OR v_unit_cost::text IN ('NaN', 'Infinity', '-Infinity')
       )) THEN
      RAISE EXCEPTION 'Invoice item quantities and prices must be valid non-negative numbers.'
        USING ERRCODE = '22023';
    END IF;

    v_line_total := pg_catalog.round(v_quantity * v_price, 2);
    v_subtotal := v_subtotal + v_line_total;
    v_total_cost := v_total_cost
      + pg_catalog.round(v_quantity * COALESCE(v_unit_cost, 0), 2);
  END LOOP;

  IF v_has_missing_cost THEN
    v_total_cost := COALESCE(NULLIF(v_existing_total_cost, 0), v_total_cost);
  END IF;

  v_subtotal := pg_catalog.round(v_subtotal, 2);
  v_total_cost := pg_catalog.round(v_total_cost, 2);
  v_vat_amount := pg_catalog.round(v_subtotal * v_vat_rate / 100, 2);
  v_grand_total := pg_catalog.round(v_subtotal + v_vat_amount, 2);

  INSERT INTO public.invoices (
    id, owner_id, company_id, invoice_number, invoice_date, due_date,
    customer_name, customer_address, customer_trn, customer_contact,
    customer_phone, customer_email, po_reference, reference, payment_terms,
    currency, subtotal, vat_rate, vat_amount, grand_total, total_cost,
    total_profit, status, notes, deleted_at
  )
  VALUES (
    v_invoice_id,
    auth.uid(),
    v_company_id,
    v_invoice_number,
    v_invoice_date,
    NULLIF(COALESCE(p_invoice ->> 'dueDate', p_invoice ->> 'due_date'), '')::date,
    v_customer_name,
    v_customer_address,
    NULLIF(COALESCE(p_invoice #>> '{customer,trn}', p_invoice ->> 'customer_trn'), ''),
    NULLIF(COALESCE(
      p_invoice #>> '{customer,contact}',
      p_invoice ->> 'customer_contact',
      ''
    ), ''),
    NULLIF(COALESCE(p_invoice #>> '{customer,phone}', p_invoice ->> 'customer_phone'), ''),
    NULLIF(COALESCE(p_invoice #>> '{customer,email}', p_invoice ->> 'customer_email'), ''),
    NULLIF(COALESCE(p_invoice ->> 'reference', p_invoice ->> 'po_reference'), ''),
    NULLIF(COALESCE(p_invoice ->> 'poNumber', p_invoice ->> 'reference_text'), ''),
    NULLIF(COALESCE(p_invoice ->> 'paymentTerms', p_invoice ->> 'payment_terms'), ''),
    COALESCE(NULLIF(p_invoice ->> 'currency', ''), 'AED'),
    v_subtotal,
    v_vat_rate,
    v_vat_amount,
    v_grand_total,
    v_total_cost,
    pg_catalog.round(v_subtotal - v_total_cost, 2),
    v_status,
    NULLIF(p_invoice ->> 'notes', ''),
    NULL
  )
  ON CONFLICT (id) DO UPDATE SET
    owner_id = auth.uid(),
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
    updated_at = pg_catalog.now()
  WHERE public.invoices.company_id = v_company_id
    AND public.invoices.deleted_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invoice was not saved in the approved company.'
      USING ERRCODE = '42501';
  END IF;

  IF v_existing_number IS NULL THEN
    INSERT INTO public.serial_registry (
      company_id, doc_type, prefix, serial_number, invoice_number, invoice_id
    )
    VALUES (
      v_company_id, 'tax_invoice', v_prefix, v_serial, v_invoice_number, v_invoice_id
    );
  END IF;

  DELETE FROM public.invoice_items WHERE invoice_id = v_invoice_id;
  FOR v_item IN SELECT value FROM pg_catalog.jsonb_array_elements(p_items)
  LOOP
    v_item_id := COALESCE(NULLIF(v_item ->> 'id', '')::uuid, pg_catalog.gen_random_uuid());
    v_quantity := COALESCE(
      NULLIF(v_item ->> 'qty', '')::numeric,
      NULLIF(v_item ->> 'quantity', '')::numeric
    );
    v_price := COALESCE(
      NULLIF(v_item ->> 'price', '')::numeric,
      NULLIF(v_item ->> 'unit_price', '')::numeric
    );
    v_unit_cost := NULLIF(
      COALESCE(v_item ->> 'unitCost', v_item ->> 'unit_cost', ''),
      ''
    )::numeric;
    v_line_total := pg_catalog.round(v_quantity * v_price, 2);

    INSERT INTO public.invoice_items (
      id, invoice_id, item_code, description, quantity, uom,
      unit_price, unit_cost, vat_rate, line_total
    )
    VALUES (
      v_item_id,
      v_invoice_id,
      NULLIF(COALESCE(v_item ->> 'code', v_item ->> 'item_code'), ''),
      COALESCE(v_item ->> 'description', ''),
      v_quantity,
      COALESCE(NULLIF(COALESCE(v_item ->> 'unit', v_item ->> 'uom'), ''), 'ea'),
      v_price,
      v_unit_cost,
      v_vat_rate,
      v_line_total
    );
  END LOOP;

  RETURN v_invoice_id;
END;
$function$;
ALTER FUNCTION public.save_invoice(jsonb, jsonb) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.save_invoice(jsonb, jsonb)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.save_invoice(jsonb, jsonb) TO authenticated;
