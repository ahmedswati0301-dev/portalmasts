BEGIN;

DO $preflight$
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'Apply this migration as the Supabase postgres role.';
  END IF;
  IF pg_catalog.to_regclass('public.invoices') IS NOT NULL
     OR pg_catalog.to_regclass('public.invoice_items') IS NOT NULL THEN
    RAISE EXCEPTION
      'Invoice tables already exist. Do not run the fresh-project baseline over an existing schema.';
  END IF;
END;
$preflight$;

CREATE TABLE public.invoices (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE RESTRICT,
  invoice_number text NOT NULL,
  invoice_date date NOT NULL,
  due_date date,
  customer_name text NOT NULL CHECK (pg_catalog.length(pg_catalog.btrim(customer_name)) > 0),
  customer_address text NOT NULL DEFAULT '',
  customer_trn text,
  customer_contact text,
  customer_phone text,
  customer_email text,
  po_reference text,
  reference text,
  payment_terms text,
  currency text NOT NULL DEFAULT 'AED',
  subtotal numeric(14, 2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  vat_rate numeric(5, 2) NOT NULL DEFAULT 0 CHECK (vat_rate BETWEEN 0 AND 100),
  vat_amount numeric(14, 2) NOT NULL DEFAULT 0 CHECK (vat_amount >= 0),
  grand_total numeric(14, 2) NOT NULL DEFAULT 0 CHECK (grand_total >= 0),
  total_cost numeric(15, 2) NOT NULL DEFAULT 0 CHECK (total_cost >= 0),
  total_profit numeric(15, 2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'finalized'
    CHECK (status IN ('draft', 'finalized', 'cancelled')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX invoices_owner_date_idx
  ON public.invoices (owner_id, invoice_date DESC);

CREATE TABLE public.invoice_items (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  invoice_id uuid NOT NULL
    REFERENCES public.invoices (id) ON DELETE CASCADE,
  item_code text,
  description text NOT NULL,
  quantity numeric(14, 3) NOT NULL CHECK (quantity >= 0),
  uom text NOT NULL DEFAULT 'ea',
  unit_price numeric(14, 2) NOT NULL CHECK (unit_price >= 0),
  unit_cost numeric(14, 2) CHECK (unit_cost IS NULL OR unit_cost >= 0),
  vat_rate numeric(5, 2) NOT NULL DEFAULT 0 CHECK (vat_rate BETWEEN 0 AND 100),
  line_total numeric(14, 2) NOT NULL DEFAULT 0 CHECK (line_total >= 0)
);

CREATE INDEX invoice_items_invoice_id_idx
  ON public.invoice_items (invoice_id);

ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.invoices, public.invoice_items
  FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
