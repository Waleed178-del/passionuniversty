-- Idempotency: one final receipt per confirmed payment.
DELETE FROM public.receipts r
USING public.receipts r2
WHERE r.payment_record_id = r2.payment_record_id AND r.ctid > r2.ctid;

ALTER TABLE public.receipts
  ADD CONSTRAINT receipts_payment_record_unique UNIQUE (payment_record_id);

-- Human-readable receipt numbering, serialized by an advisory lock.
CREATE OR REPLACE FUNCTION public.next_receipt_number()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  prefix text := 'RCP-' || to_char(now(), 'YYYY') || '-';
  last_no text;
  seq integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('receipt_number:' || prefix));
  SELECT receipt_number INTO last_no
  FROM public.receipts
  WHERE receipt_number LIKE prefix || '%'
  ORDER BY receipt_number DESC
  LIMIT 1;
  seq := COALESCE(NULLIF(regexp_replace(COALESCE(last_no, ''), '^.*-', ''), '')::int, 0) + 1;
  RETURN prefix || lpad(seq::text, 4, '0');
END;
$$;

REVOKE ALL ON FUNCTION public.next_receipt_number() FROM PUBLIC, anon, authenticated;

-- Recompute paid amount/status from confirmed payments, then finalise the
-- invoice and issue the receipt + audit trail for the confirmed payment.
CREATE OR REPLACE FUNCTION public.recompute_invoice_payment_state()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  target uuid := COALESCE(NEW.invoice_id, OLD.invoice_id);
  paid numeric(14,2);
  inv public.invoices;
  new_status public.invoice_status;
  rec public.receipts;
  outstanding numeric(14,2);
  actor uuid := auth.uid();
  student_user uuid;
BEGIN
  IF target IS NULL THEN RETURN NULL; END IF;

  SELECT COALESCE(SUM(amount), 0) INTO paid
  FROM public.payment_records
  WHERE invoice_id = target AND status = 'confirmed';

  SELECT * INTO inv FROM public.invoices WHERE id = target FOR UPDATE;
  IF inv.id IS NULL THEN RETURN NULL; END IF;

  new_status := CASE
    WHEN inv.status IN ('cancelled', 'draft') THEN inv.status
    WHEN paid >= inv.total_amount AND inv.total_amount > 0 THEN 'paid'::public.invoice_status
    WHEN paid > 0 THEN 'partial'::public.invoice_status
    WHEN inv.due_at IS NOT NULL AND inv.due_at < now() THEN 'overdue'::public.invoice_status
    ELSE 'issued'::public.invoice_status
  END;

  UPDATE public.invoices
     SET paid_amount = paid,
         status = new_status,
         -- a paid invoice is a final document: it always carries an issue date
         issued_at = CASE
           WHEN issued_at IS NULL AND new_status IN ('paid', 'partial', 'issued', 'overdue')
             THEN now() ELSE issued_at END,
         updated_at = now()
   WHERE id = target;

  IF new_status IS DISTINCT FROM inv.status THEN
    INSERT INTO public.audit_log (actor_id, action, entity, entity_id, metadata)
    VALUES (actor, 'invoices.status.' || new_status::text, 'invoices', inv.id,
            jsonb_build_object('from', inv.status, 'to', new_status,
                               'paid_amount', paid, 'total_amount', inv.total_amount,
                               'automatic', true));
  END IF;

  -- Only a newly confirmed payment produces a receipt.
  IF TG_OP = 'DELETE' OR NEW.status <> 'confirmed'
     OR (TG_OP = 'UPDATE' AND OLD.status = 'confirmed') THEN
    RETURN NULL;
  END IF;

  INSERT INTO public.audit_log (actor_id, action, entity, entity_id, metadata)
  VALUES (COALESCE(NEW.confirmed_by, actor), 'payment_records.confirmed', 'payment_records', NEW.id,
          jsonb_build_object('invoice_id', inv.id, 'amount', NEW.amount,
                             'currency', NEW.currency, 'method', NEW.payment_method));

  -- Remaining balance across the student's live invoices, after this payment.
  SELECT COALESCE(SUM(GREATEST(i.total_amount - i.paid_amount, 0)), 0) INTO outstanding
  FROM public.invoices i
  WHERE i.student_id = NEW.student_id
    AND i.status NOT IN ('draft', 'cancelled');

  INSERT INTO public.receipts (receipt_number, payment_record_id, student_id, amount, currency, balance_after)
  VALUES (public.next_receipt_number(), NEW.id, NEW.student_id, NEW.amount, NEW.currency, outstanding)
  ON CONFLICT (payment_record_id) DO NOTHING
  RETURNING * INTO rec;

  IF rec.id IS NULL THEN
    RETURN NULL;
  END IF;

  INSERT INTO public.audit_log (actor_id, action, entity, entity_id, metadata)
  VALUES (COALESCE(NEW.confirmed_by, actor), 'receipts.issued', 'receipts', rec.id,
          jsonb_build_object('receipt_number', rec.receipt_number, 'invoice_id', inv.id,
                             'invoice_number', inv.invoice_number,
                             'payment_record_id', NEW.id, 'amount', rec.amount,
                             'currency', rec.currency, 'balance_after', rec.balance_after,
                             'invoice_status', new_status, 'automatic', true));

  SELECT s.user_id INTO student_user FROM public.students s WHERE s.id = NEW.student_id;
  IF student_user IS NOT NULL THEN
    INSERT INTO public.notifications (user_id, source_system, title, message, link)
    VALUES (student_user, 'system',
            'Receipt ' || rec.receipt_number,
            'Payment of ' || to_char(rec.amount, 'FM999999999990.00') || ' ' || rec.currency ||
            ' confirmed for invoice ' || inv.invoice_number || '.',
            '/fees');
  END IF;

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.recompute_invoice_payment_state() FROM PUBLIC, anon, authenticated;
