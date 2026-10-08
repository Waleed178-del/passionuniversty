-- Checkout rows are written only by the server after it authorises the caller
-- and talks to the gateway; browsers may read their own rows but never forge one.
REVOKE INSERT, UPDATE, DELETE ON public.payment_attempts FROM authenticated;
ALTER TABLE public.payment_attempts ADD COLUMN IF NOT EXISTS gateway_tran_id text;
ALTER TABLE public.payment_attempts ADD COLUMN IF NOT EXISTS needs_review boolean NOT NULL DEFAULT false;

UPDATE public.payment_providers SET is_active = false WHERE code = 'sham_cash';
UPDATE public.payment_providers
   SET is_active = true, supports_webhook = true,
       config = config || '{"checkout_expiry_minutes": 10, "currencies": ["USD","SYP"]}'::jsonb
 WHERE code = 'shamcash';

-- Settlement rules for real money:
--  * a confirmed gateway payment always produces a payment record, even when the
--    attempt was cancelled/expired locally or the invoice changed meanwhile —
--    money that moved must never be dropped; such rows are flagged for review.
--  * a succeeded attempt is final; repeats are no-ops.
CREATE OR REPLACE FUNCTION public.settle_payment_attempt(
  _provider_code text,
  _provider_ref text,
  _status text,
  _payload jsonb DEFAULT '{}'::jsonb,
  _failure_reason text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  att public.payment_attempts;
  inv public.invoices;
  rec_id uuid;
  outstanding numeric(14,2);
  review boolean := false;
  review_reason text := NULL;
BEGIN
  IF _status NOT IN ('succeeded','failed','expired','cancelled') THEN
    RAISE EXCEPTION 'INVALID_STATUS: %', _status;
  END IF;

  IF NOT pg_try_advisory_xact_lock(hashtext(_provider_code || ':' || _provider_ref)) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'locked');
  END IF;

  SELECT * INTO att FROM public.payment_attempts
   WHERE provider_code = _provider_code AND provider_ref = _provider_ref
   FOR UPDATE;

  IF att.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'attempt_not_found');
  END IF;

  IF att.status = 'succeeded' OR (att.status <> 'pending' AND _status <> 'succeeded') THEN
    RETURN jsonb_build_object('ok', true, 'reason', 'already_settled', 'status', att.status,
                              'attempt_id', att.id, 'payment_record_id', att.payment_record_id);
  END IF;

  IF _status <> 'succeeded' THEN
    UPDATE public.payment_attempts
       SET status = _status::public.payment_attempt_status,
           failure_reason = _failure_reason,
           provider_payload = COALESCE(_payload, '{}'::jsonb),
           settled_at = now()
     WHERE id = att.id;
    RETURN jsonb_build_object('ok', true, 'status', _status, 'attempt_id', att.id);
  END IF;

  SELECT * INTO inv FROM public.invoices WHERE id = att.invoice_id FOR UPDATE;
  IF inv.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invoice_not_found');
  END IF;

  IF att.status <> 'pending' THEN
    review := true; review_reason := 'paid_after_' || att.status::text;
  ELSIF inv.status IN ('draft','cancelled') THEN
    review := true; review_reason := 'invoice_not_payable';
  ELSE
    outstanding := COALESCE(inv.total_amount,0) - COALESCE(inv.paid_amount,0);
    IF att.amount > outstanding + 0.005 THEN
      review := true; review_reason := 'exceeds_outstanding';
    END IF;
  END IF;

  INSERT INTO public.payment_records (
    invoice_id, student_id, amount, currency, payment_method, payment_date,
    status, confirmed_at, provider_transaction_id, provider_session_id, provider_metadata
  ) VALUES (
    inv.id, att.student_id, att.amount, att.currency, att.provider_code, now(),
    'confirmed', now(), COALESCE(_payload->>'tranId', _provider_ref), att.id::text,
    COALESCE(_payload, '{}'::jsonb) || jsonb_build_object('bill_no', _provider_ref, 'review_reason', review_reason)
  ) RETURNING id INTO rec_id;

  UPDATE public.payment_attempts
     SET status = 'succeeded', payment_record_id = rec_id,
         gateway_tran_id = _payload->>'tranId',
         needs_review = review,
         failure_reason = review_reason,
         provider_payload = COALESCE(_payload, '{}'::jsonb), settled_at = now()
   WHERE id = att.id;

  INSERT INTO public.audit_log (actor_id, action, entity, entity_id, metadata)
  VALUES (att.created_by, 'payment_attempts.settled', 'payment_attempts', att.id,
          jsonb_build_object('invoice_id', inv.id, 'amount', att.amount, 'provider_ref', _provider_ref,
                             'payment_record_id', rec_id, 'review_reason', review_reason));

  RETURN jsonb_build_object('ok', true, 'status', 'succeeded', 'attempt_id', att.id,
                            'payment_record_id', rec_id, 'needs_review', review);
END; $$;

REVOKE ALL ON FUNCTION public.settle_payment_attempt(text, text, text, jsonb, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_payment_attempt(text, text, text, jsonb, text) TO service_role;