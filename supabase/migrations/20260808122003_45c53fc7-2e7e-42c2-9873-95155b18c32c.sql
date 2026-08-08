-- 1. Enum for attempt lifecycle
DO $$ BEGIN
  CREATE TYPE public.payment_attempt_status AS ENUM ('pending','succeeded','failed','expired','cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. Payment attempts
CREATE TABLE IF NOT EXISTS public.payment_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  provider_code text NOT NULL DEFAULT 'shamcash',
  idempotency_key uuid NOT NULL,
  provider_ref text,
  checkout_url text,
  amount numeric(14,2) NOT NULL CHECK (amount > 0),
  currency text NOT NULL DEFAULT 'SYP',
  status public.payment_attempt_status NOT NULL DEFAULT 'pending',
  failure_reason text,
  payment_record_id uuid REFERENCES public.payment_records(id) ON DELETE SET NULL,
  provider_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '30 minutes',
  settled_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS payment_attempts_idempotency_key_uidx
  ON public.payment_attempts (idempotency_key);
CREATE UNIQUE INDEX IF NOT EXISTS payment_attempts_provider_ref_uidx
  ON public.payment_attempts (provider_code, provider_ref) WHERE provider_ref IS NOT NULL;
CREATE INDEX IF NOT EXISTS payment_attempts_invoice_idx ON public.payment_attempts (invoice_id);
CREATE INDEX IF NOT EXISTS payment_attempts_student_idx ON public.payment_attempts (student_id);

GRANT SELECT, INSERT, UPDATE ON public.payment_attempts TO authenticated;
GRANT ALL ON public.payment_attempts TO service_role;

ALTER TABLE public.payment_attempts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Students read own payment attempts"
  ON public.payment_attempts FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.students s WHERE s.id = payment_attempts.student_id AND s.user_id = auth.uid())
    OR public.is_registry_officer(auth.uid())
    OR private.has_role(auth.uid(), 'finance_staff')
  );

CREATE POLICY "Students start own payment attempts"
  ON public.payment_attempts FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.students s WHERE s.id = payment_attempts.student_id AND s.user_id = auth.uid())
    OR public.is_registry_officer(auth.uid())
    OR private.has_role(auth.uid(), 'finance_staff')
  );

CREATE POLICY "Owners cancel own pending attempts"
  ON public.payment_attempts FOR UPDATE TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.students s WHERE s.id = payment_attempts.student_id AND s.user_id = auth.uid())
    OR public.is_registry_officer(auth.uid())
    OR private.has_role(auth.uid(), 'finance_staff')
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.students s WHERE s.id = payment_attempts.student_id AND s.user_id = auth.uid())
    OR public.is_registry_officer(auth.uid())
    OR private.has_role(auth.uid(), 'finance_staff')
  );

CREATE TRIGGER payment_attempts_set_updated_at
  BEFORE UPDATE ON public.payment_attempts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Webhook event ledger (dedupe + forensics)
CREATE TABLE IF NOT EXISTS public.payment_webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_code text NOT NULL DEFAULT 'shamcash',
  event_ref text NOT NULL,
  provider_ref text,
  signature_verified boolean NOT NULL DEFAULT false,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  result text,
  processed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS payment_webhook_events_ref_uidx
  ON public.payment_webhook_events (provider_code, event_ref);

GRANT SELECT ON public.payment_webhook_events TO authenticated;
GRANT ALL ON public.payment_webhook_events TO service_role;

ALTER TABLE public.payment_webhook_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Finance staff read webhook events"
  ON public.payment_webhook_events FOR SELECT TO authenticated
  USING (public.is_registry_officer(auth.uid()) OR private.has_role(auth.uid(), 'finance_staff'));

-- 4. Concurrency-safe settlement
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
BEGIN
  IF _status NOT IN ('succeeded','failed','expired','cancelled') THEN
    RAISE EXCEPTION 'INVALID_STATUS: %', _status;
  END IF;

  -- Transaction-level advisory lock keyed on the gateway reference: the webhook
  -- and the reconciliation poller can never settle the same payment twice.
  IF NOT pg_try_advisory_xact_lock(hashtext(_provider_code || ':' || _provider_ref)) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'locked');
  END IF;

  SELECT * INTO att FROM public.payment_attempts
   WHERE provider_code = _provider_code AND provider_ref = _provider_ref
   FOR UPDATE;

  IF att.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'attempt_not_found');
  END IF;

  IF att.status <> 'pending' THEN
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
  IF inv.status IN ('draft','cancelled') THEN
    UPDATE public.payment_attempts
       SET status = 'failed', failure_reason = 'invoice_not_payable',
           provider_payload = COALESCE(_payload, '{}'::jsonb), settled_at = now()
     WHERE id = att.id;
    RETURN jsonb_build_object('ok', false, 'reason', 'invoice_not_payable');
  END IF;

  outstanding := COALESCE(inv.total_amount,0) - COALESCE(inv.paid_amount,0);
  IF att.amount > outstanding + 0.005 THEN
    UPDATE public.payment_attempts
       SET status = 'failed', failure_reason = 'exceeds_outstanding',
           provider_payload = COALESCE(_payload, '{}'::jsonb), settled_at = now()
     WHERE id = att.id;
    RETURN jsonb_build_object('ok', false, 'reason', 'exceeds_outstanding', 'outstanding', outstanding);
  END IF;

  INSERT INTO public.payment_records (
    invoice_id, student_id, amount, currency, payment_method, payment_date,
    status, confirmed_at, provider_transaction_id, provider_session_id, provider_metadata
  ) VALUES (
    inv.id, att.student_id, att.amount, att.currency, att.provider_code, now(),
    'confirmed', now(), _provider_ref, att.id::text, COALESCE(_payload, '{}'::jsonb)
  ) RETURNING id INTO rec_id;

  UPDATE public.payment_attempts
     SET status = 'succeeded', payment_record_id = rec_id,
         provider_payload = COALESCE(_payload, '{}'::jsonb), settled_at = now()
   WHERE id = att.id;

  INSERT INTO public.audit_log (actor_id, action, entity, entity_id, metadata)
  VALUES (att.created_by, 'payment_attempts.settled', 'payment_attempts', att.id,
          jsonb_build_object('invoice_id', inv.id, 'amount', att.amount,
                             'provider_ref', _provider_ref, 'payment_record_id', rec_id));

  RETURN jsonb_build_object('ok', true, 'status', 'succeeded', 'attempt_id', att.id,
                            'payment_record_id', rec_id);
END; $$;

REVOKE ALL ON FUNCTION public.settle_payment_attempt(text, text, text, jsonb, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.settle_payment_attempt(text, text, text, jsonb, text) TO service_role;

-- 5. Register ShamCash provider
INSERT INTO public.payment_providers (code, name_en, name_ar, is_active, supports_webhook, config)
VALUES ('shamcash', 'ShamCash', 'شام كاش', true, true, '{"checkout_expiry_minutes": 30}'::jsonb)
ON CONFLICT (code) DO UPDATE SET is_active = true, supports_webhook = true;