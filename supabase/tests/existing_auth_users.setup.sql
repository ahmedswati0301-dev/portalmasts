-- Disposable-project fixture only. Run after the invoice baseline and before
-- company_auth_approval in a fresh test project.
-- One synthetic Auth row uses the migration's designated admin UUID; another
-- intentionally predates it to verify identity, not created_at order, selects the admin.
-- This script never belongs on production.
DO $empty_disposable_precondition$
BEGIN
  IF EXISTS (SELECT 1 FROM auth.users) THEN
    RAISE EXCEPTION 'Use a fresh disposable project with no Auth users.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.invoices
    WHERE invoice_number = 'AUTHZ-PRESERVED-COMPANY-001'
  ) THEN
    RAISE EXCEPTION 'The disposable invoice fixture already exists.';
  END IF;
END;
$empty_disposable_precondition$;

INSERT INTO auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
VALUES
  (
    '00000000-0000-4000-8000-000000000201', 'authenticated', 'authenticated',
    'existing-earlier@example.test', 'test-only', pg_catalog.now(),
    '{"provider":"google","providers":["google"]}'::jsonb,
    '{"full_name":"Earlier Created User"}'::jsonb,
    '2019-12-31 00:00:00+00', pg_catalog.now()
  ),
  (
    '4f7fd646-dfb5-448a-8884-2ff73ea22c77', 'authenticated', 'authenticated',
    'intended-admin@example.test', 'test-only', pg_catalog.now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"display_name":"Intended Admin"}'::jsonb,
    '2020-01-01 00:00:00+00', pg_catalog.now()
  ),
  (
    '00000000-0000-4000-8000-000000000202', 'authenticated', 'authenticated',
    'existing-second@example.test', 'test-only', pg_catalog.now(),
    '{"provider":"google","providers":["google"]}'::jsonb,
    '{"full_name":"Existing Second User"}'::jsonb,
    '2020-01-02 00:00:00+00', pg_catalog.now()
  );

WITH fixture_invoice AS (
  INSERT INTO public.invoices (
    owner_id, invoice_number, invoice_date, customer_name, customer_address,
    subtotal, vat_rate, vat_amount, grand_total, total_profit
  )
  VALUES (
    '4f7fd646-dfb5-448a-8884-2ff73ea22c77',
    'AUTHZ-PRESERVED-COMPANY-001',
    CURRENT_DATE,
    'Bootstrap preservation fixture',
    'Disposable fixture',
    125,
    0,
    0,
    125,
    125
  )
  RETURNING id
)
INSERT INTO public.invoice_items (
  invoice_id, description, quantity, uom, unit_price, vat_rate, line_total
)
SELECT id, 'Bootstrap preservation item', 1, 'ea', 125, 0, 125
FROM fixture_invoice;
