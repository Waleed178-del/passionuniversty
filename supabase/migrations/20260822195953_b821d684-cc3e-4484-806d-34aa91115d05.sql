-- On-site payment confirmation: student declarations + staff attestation on payment_records.

-- One open (pending) declaration per invoice, race-safe.
CREATE UNIQUE INDEX IF NOT EXISTS payment_records_one_pending_per_invoice
  ON public.payment_records (invoice_id)
  WHERE status = 'pending';

-- Students may declare their own pending on-site payment, within bounds.
CREATE POLICY "students_insert_own_pending_payment"
ON public.payment_records
FOR INSERT
TO authenticated
WITH CHECK (
  status = 'pending'
  AND amount > 0
  AND payment_method IN ('cash', 'bank_transfer')
  AND confirmed_by IS NULL
  AND confirmed_at IS NULL
  AND EXISTS (
    SELECT 1 FROM public.students s
    WHERE s.id = student_id AND s.user_id = auth.uid()
  )
  AND EXISTS (
    SELECT 1 FROM public.invoices i
    WHERE i.id = invoice_id
      AND i.student_id = payment_records.student_id
      AND i.status NOT IN ('draft', 'cancelled')
      AND amount <= (i.total_amount - i.paid_amount)
  )
);

-- Students may withdraw their own still-pending declaration, and nothing else.
CREATE POLICY "students_withdraw_own_pending_payment"
ON public.payment_records
FOR UPDATE
TO authenticated
USING (
  status = 'pending'
  AND EXISTS (
    SELECT 1 FROM public.students s
    WHERE s.id = student_id AND s.user_id = auth.uid()
  )
)
WITH CHECK (
  status = 'withdrawn'
  AND EXISTS (
    SELECT 1 FROM public.students s
    WHERE s.id = student_id AND s.user_id = auth.uid()
  )
);

-- Field protection: identity immutability, terminal states, allowed transitions.
CREATE OR REPLACE FUNCTION public.protect_payment_record_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
  IF current_setting('role', true) = 'service_role' OR auth.role() = 'service_role' THEN
    RETURN NEW;
  END IF;

  -- A payment's identity is immutable for everyone: it can never be silently
  -- reassigned to a different invoice or student after the fact.
  IF NEW.invoice_id IS DISTINCT FROM OLD.invoice_id
     OR NEW.student_id IS DISTINCT FROM OLD.student_id THEN
    RAISE EXCEPTION 'IMMUTABLE_FIELD: invoice_id/student_id';
  END IF;

  -- Resolved payments are terminal; a receipt may already reference the row.
  IF OLD.status IN ('confirmed', 'cancelled', 'withdrawn', 'refunded') THEN
    RAISE EXCEPTION 'PAYMENT_TERMINAL: %', OLD.status;
  END IF;

  IF private.is_finance_staff(auth.uid()) THEN
    IF NEW.status = OLD.status THEN
      RETURN NEW; -- non-status edits on a still-open row
    END IF;
    IF NEW.status = 'confirmed' THEN
      -- Confirmation is a human attestation: someone must sign it.
      IF NEW.confirmed_by IS NULL THEN
        RAISE EXCEPTION 'CONFIRMER_REQUIRED';
      END IF;
      NEW.confirmed_at := COALESCE(NEW.confirmed_at, now());
      RETURN NEW;
    END IF;
    IF NEW.status IN ('cancelled', 'failed') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'ILLEGAL_TRANSITION: % -> %', OLD.status, NEW.status;
  END IF;

  -- Owner path: the only allowed transition is pending -> withdrawn, and no
  -- other column may move.
  IF NOT (OLD.status = 'pending' AND NEW.status = 'withdrawn') THEN
    RAISE EXCEPTION 'ILLEGAL_TRANSITION: % -> %', OLD.status, NEW.status;
  END IF;
  NEW.amount := OLD.amount;
  NEW.currency := OLD.currency;
  NEW.payment_method := OLD.payment_method;
  NEW.payment_date := OLD.payment_date;
  NEW.provider_metadata := OLD.provider_metadata;
  NEW.failure_reason := OLD.failure_reason;
  NEW.confirmed_by := OLD.confirmed_by;
  NEW.confirmed_at := OLD.confirmed_at;
  NEW.provider_transaction_id := OLD.provider_transaction_id;
  NEW.provider_session_id := OLD.provider_session_id;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER payment_records_protect_fields
  BEFORE UPDATE ON public.payment_records
  FOR EACH ROW EXECUTE FUNCTION public.protect_payment_record_fields();