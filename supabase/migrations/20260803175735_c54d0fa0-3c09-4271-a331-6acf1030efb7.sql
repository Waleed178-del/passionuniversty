-- Fee catalogue
CREATE TABLE public.fee_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name_ar text NOT NULL,
  name_en text NOT NULL,
  category public.fee_category NOT NULL DEFAULT 'other',
  default_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (default_amount >= 0),
  currency text NOT NULL DEFAULT 'SYP',
  is_active boolean NOT NULL DEFAULT true,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.fee_items TO authenticated;
GRANT ALL ON public.fee_items TO service_role;
ALTER TABLE public.fee_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "fee_items_select_authenticated" ON public.fee_items
  FOR SELECT TO authenticated
  USING (is_active OR private.is_finance_staff(auth.uid()));
CREATE POLICY "fee_items_write_finance" ON public.fee_items
  FOR ALL TO authenticated
  USING (private.is_finance_staff(auth.uid()))
  WITH CHECK (private.is_finance_staff(auth.uid()));

CREATE TRIGGER fee_items_set_updated_at
  BEFORE UPDATE ON public.fee_items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Invoice line items
CREATE TABLE public.invoice_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  fee_item_id uuid REFERENCES public.fee_items(id) ON DELETE SET NULL,
  description text NOT NULL,
  quantity numeric(10,2) NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (unit_amount >= 0),
  line_total numeric(14,2) GENERATED ALWAYS AS (quantity * unit_amount) STORED,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX invoice_lines_invoice_id_idx ON public.invoice_lines(invoice_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.invoice_lines TO authenticated;
GRANT ALL ON public.invoice_lines TO service_role;
ALTER TABLE public.invoice_lines ENABLE ROW LEVEL SECURITY;

CREATE POLICY "invoice_lines_select_finance_or_owner" ON public.invoice_lines
  FOR SELECT TO authenticated
  USING (
    private.is_finance_staff(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.invoices i
      WHERE i.id = invoice_lines.invoice_id
        AND private.owns_student_row(auth.uid(), i.student_id)
    )
  );
CREATE POLICY "invoice_lines_write_finance" ON public.invoice_lines
  FOR ALL TO authenticated
  USING (private.is_finance_staff(auth.uid()))
  WITH CHECK (private.is_finance_staff(auth.uid()));

CREATE TRIGGER invoice_lines_set_updated_at
  BEFORE UPDATE ON public.invoice_lines
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Recompute invoice totals from its lines
CREATE OR REPLACE FUNCTION public.recompute_invoice_totals()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target uuid := COALESCE(NEW.invoice_id, OLD.invoice_id);
  sub numeric(14,2);
BEGIN
  SELECT COALESCE(SUM(line_total), 0) INTO sub
  FROM public.invoice_lines WHERE invoice_id = target;

  UPDATE public.invoices
     SET subtotal_amount = sub,
         total_amount = GREATEST(sub - COALESCE(discount_amount, 0), 0),
         updated_at = now()
   WHERE id = target;

  RETURN NULL;
END;
$$;

CREATE TRIGGER invoice_lines_recompute_totals
  AFTER INSERT OR UPDATE OR DELETE ON public.invoice_lines
  FOR EACH ROW EXECUTE FUNCTION public.recompute_invoice_totals();

-- Recompute paid amount and status from confirmed payments
CREATE OR REPLACE FUNCTION public.recompute_invoice_payment_state()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target uuid := COALESCE(NEW.invoice_id, OLD.invoice_id);
  paid numeric(14,2);
  inv public.invoices;
BEGIN
  IF target IS NULL THEN RETURN NULL; END IF;

  SELECT COALESCE(SUM(amount), 0) INTO paid
  FROM public.payment_records
  WHERE invoice_id = target AND status = 'confirmed';

  SELECT * INTO inv FROM public.invoices WHERE id = target;
  IF inv.id IS NULL THEN RETURN NULL; END IF;

  UPDATE public.invoices
     SET paid_amount = paid,
         status = CASE
           WHEN inv.status IN ('cancelled', 'draft') THEN inv.status
           WHEN paid >= inv.total_amount AND inv.total_amount > 0 THEN 'paid'::public.invoice_status
           WHEN paid > 0 THEN 'partial'::public.invoice_status
           WHEN inv.due_at IS NOT NULL AND inv.due_at < now() THEN 'overdue'::public.invoice_status
           ELSE 'issued'::public.invoice_status
         END,
         updated_at = now()
   WHERE id = target;

  RETURN NULL;
END;
$$;

CREATE TRIGGER payment_records_recompute_invoice
  AFTER INSERT OR UPDATE OR DELETE ON public.payment_records
  FOR EACH ROW EXECUTE FUNCTION public.recompute_invoice_payment_state();