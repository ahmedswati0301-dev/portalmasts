BEGIN;

DO $preflight$
DECLARE
  v_companies oid := pg_catalog.to_regclass('public.companies');
  v_invoices oid := pg_catalog.to_regclass('public.invoices');
  v_company_id_attnum smallint;
  v_invoice_id_attnum smallint;
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION
      'Apply this migration as the Supabase postgres role.';
  END IF;

  IF v_companies IS NULL OR v_invoices IS NULL THEN
    RAISE EXCEPTION
      'Expected public.companies and public.invoices to exist before creating Profit & Loss tables.';
  END IF;

  IF (
    SELECT count(*)
    FROM pg_catalog.pg_class AS c
    WHERE c.oid IN (v_companies, v_invoices)
      AND c.relkind IN ('r', 'p')
  ) <> 2 THEN
    RAISE EXCEPTION
      'public.companies and public.invoices must both be tables.';
  END IF;

  SELECT a.attnum
  INTO v_company_id_attnum
  FROM pg_catalog.pg_attribute AS a
  WHERE a.attrelid = v_companies
    AND a.attname = 'id'
    AND a.atttypid = 'uuid'::pg_catalog.regtype
    AND a.attnotnull
    AND a.attnum > 0
    AND NOT a.attisdropped;

  SELECT a.attnum
  INTO v_invoice_id_attnum
  FROM pg_catalog.pg_attribute AS a
  WHERE a.attrelid = v_invoices
    AND a.attname = 'id'
    AND a.atttypid = 'uuid'::pg_catalog.regtype
    AND a.attnotnull
    AND a.attnum > 0
    AND NOT a.attisdropped;

  IF v_company_id_attnum IS NULL
     OR NOT EXISTS (
       SELECT 1
       FROM pg_catalog.pg_constraint AS c
       WHERE c.conrelid = v_companies
         AND c.contype IN ('p', 'u')
         AND c.conkey = ARRAY[v_company_id_attnum]::smallint[]
     ) THEN
    RAISE EXCEPTION
      'public.companies.id must be a non-null UUID primary key or unique key.';
  END IF;

  IF v_invoice_id_attnum IS NULL
     OR NOT EXISTS (
       SELECT 1
       FROM pg_catalog.pg_constraint AS c
       WHERE c.conrelid = v_invoices
         AND c.contype IN ('p', 'u')
         AND c.conkey = ARRAY[v_invoice_id_attnum]::smallint[]
     ) THEN
    RAISE EXCEPTION
      'public.invoices.id must be a non-null UUID primary key or unique key.';
  END IF;

  IF pg_catalog.to_regclass('public.profit_loss_records') IS NOT NULL
     OR pg_catalog.to_regclass('public.profit_loss_cost_items') IS NOT NULL THEN
    RAISE EXCEPTION
      'At least one Profit & Loss table already exists. This create-only migration makes no changes; inspect the existing schema before proceeding.';
  END IF;
END;
$preflight$;

CREATE TABLE public.profit_loss_records (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  company_id uuid NOT NULL
    REFERENCES public.companies (id) ON DELETE RESTRICT,
  linked_invoice_id uuid
    REFERENCES public.invoices (id) ON DELETE SET NULL,
  customer_name text,
  customer_trn text,
  invoice_number text,
  po_number text,
  invoice_date date,
  invoice_amount numeric(14, 2) NOT NULL DEFAULT 0,
  cost_subtotal numeric(14, 2) NOT NULL DEFAULT 0,
  cost_vat numeric(14, 2) NOT NULL DEFAULT 0,
  total_cost numeric(14, 2) NOT NULL DEFAULT 0,
  profit_loss numeric(14, 2) NOT NULL DEFAULT 0,
  margin_percent numeric(8, 2),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE TABLE public.profit_loss_cost_items (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  record_id uuid NOT NULL
    REFERENCES public.profit_loss_records (id) ON DELETE CASCADE,
  description text,
  line_number integer,
  amount numeric(14, 2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX profit_loss_records_company_id_idx
  ON public.profit_loss_records (company_id);
CREATE INDEX profit_loss_records_linked_invoice_id_idx
  ON public.profit_loss_records (linked_invoice_id);
CREATE UNIQUE INDEX profit_loss_records_company_linked_invoice_uidx
  ON public.profit_loss_records (company_id, linked_invoice_id)
  WHERE linked_invoice_id IS NOT NULL;
CREATE INDEX profit_loss_cost_items_record_id_idx
  ON public.profit_loss_cost_items (record_id);

ALTER TABLE public.profit_loss_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profit_loss_cost_items ENABLE ROW LEVEL SECURITY;

COMMIT;
