BEGIN;

DO $preflight$
BEGIN
  IF pg_catalog.to_regclass('public.companies') IS NULL
     OR pg_catalog.to_regclass('public.company_members') IS NULL
     OR pg_catalog.to_regclass('public.document_studio_profiles') IS NULL
     OR pg_catalog.to_regprocedure('public.my_company_id()') IS NULL THEN
    RAISE EXCEPTION
      'The GRN and invoice tracker requires the existing company membership schema.';
  END IF;
END;
$preflight$;

CREATE TABLE public.grn_invoice_records (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.my_company_id()
    REFERENCES public.companies (id) ON DELETE RESTRICT,
  po_number text NOT NULL
    CHECK (
      pg_catalog.length(pg_catalog.btrim(po_number)) BETWEEN 1 AND 100
      AND po_number = pg_catalog.upper(pg_catalog.btrim(po_number))
    ),
  po_value numeric(15, 2) NOT NULL CHECK (po_value >= 0),
  delivery_status text NOT NULL DEFAULT 'Pending'
    CHECK (delivery_status IN ('Pending', 'Delivered')),
  grn_status text NOT NULL DEFAULT 'Waiting for GRN'
    CHECK (grn_status IN ('Waiting for GRN', 'GRN Updated')),
  grn_number text NOT NULL DEFAULT '' CHECK (pg_catalog.length(grn_number) <= 100),
  invoice_submission text NOT NULL DEFAULT 'Not Submitted'
    CHECK (invoice_submission IN ('Not Submitted', 'Submitted')),
  invoice_number text NOT NULL DEFAULT '' CHECK (pg_catalog.length(invoice_number) <= 100),
  invoice_date date,
  payment_status text NOT NULL DEFAULT 'Not Started'
    CHECK (payment_status IN ('Not Started', 'Submitted', 'Invoiced', 'Approved', 'Paid')),
  expected_payment_date date,
  created_by uuid DEFAULT auth.uid()
    REFERENCES public.document_studio_profiles (id) ON DELETE SET NULL,
  updated_by uuid DEFAULT auth.uid()
    REFERENCES public.document_studio_profiles (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT grn_invoice_records_company_po_key UNIQUE (company_id, po_number),
  CONSTRAINT grn_invoice_records_grn_gate_check CHECK (
    grn_status = 'GRN Updated'
    OR (invoice_submission = 'Not Submitted' AND payment_status = 'Not Started')
  ),
  CONSTRAINT grn_invoice_records_invoice_gate_check CHECK (
    invoice_submission = 'Submitted' OR payment_status = 'Not Started'
  )
);

CREATE INDEX grn_invoice_records_company_stage_idx
  ON public.grn_invoice_records (company_id, delivery_status, grn_status, invoice_submission);
CREATE INDEX grn_invoice_records_company_payment_date_idx
  ON public.grn_invoice_records (company_id, payment_status, expected_payment_date);

CREATE FUNCTION public.grn_invoice_records_set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.created_by IS DISTINCT FROM auth.uid()
       OR NEW.updated_by IS DISTINCT FROM auth.uid() THEN
      RAISE EXCEPTION 'A PO record must be created by the signed-in user.';
    END IF;
  ELSE
    IF NEW.company_id IS DISTINCT FROM OLD.company_id
       OR (
         NEW.created_by IS DISTINCT FROM OLD.created_by
         AND auth.uid() IS NOT NULL
       ) THEN
      RAISE EXCEPTION 'A PO record cannot be moved to another company or have its creator changed.';
    END IF;
  END IF;

  NEW.updated_by := auth.uid();
  NEW.updated_at := pg_catalog.now();
  IF NEW.invoice_date IS NOT NULL AND NEW.expected_payment_date IS NULL THEN
    NEW.expected_payment_date := (NEW.invoice_date + INTERVAL '1 month')::date;
  END IF;
  RETURN NEW;
END;
$function$;
ALTER FUNCTION public.grn_invoice_records_set_updated_at() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.grn_invoice_records_set_updated_at() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER grn_invoice_records_set_updated_at
BEFORE INSERT OR UPDATE ON public.grn_invoice_records
FOR EACH ROW
EXECUTE FUNCTION public.grn_invoice_records_set_updated_at();

ALTER TABLE public.grn_invoice_records ENABLE ROW LEVEL SECURITY;

CREATE POLICY grn_invoice_records_company_select ON public.grn_invoice_records
FOR SELECT TO authenticated
USING (company_id = public.my_company_id());

CREATE POLICY grn_invoice_records_company_insert ON public.grn_invoice_records
FOR INSERT TO authenticated
WITH CHECK (
  company_id = public.my_company_id()
  AND created_by = auth.uid()
  AND updated_by = auth.uid()
);

CREATE POLICY grn_invoice_records_company_update ON public.grn_invoice_records
FOR UPDATE TO authenticated
USING (company_id = public.my_company_id())
WITH CHECK (
  company_id = public.my_company_id()
  AND updated_by = auth.uid()
);

CREATE POLICY grn_invoice_records_company_delete ON public.grn_invoice_records
FOR DELETE TO authenticated
USING (company_id = public.my_company_id());

REVOKE ALL PRIVILEGES ON TABLE public.grn_invoice_records FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.grn_invoice_records TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
