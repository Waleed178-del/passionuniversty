CREATE TABLE public.approval_requests (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  action_key text NOT NULL,
  mutation_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  initiator_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  approver_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','approved','rejected','cancelled','expired')),
  reason text,
  decision_note text,
  decided_at timestamptz,
  executed_at timestamptz,
  execution_result jsonb,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '48 hours'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT approval_requests_no_self_approval CHECK (approver_id IS NULL OR approver_id <> initiator_id)
);

CREATE INDEX approval_requests_status_idx ON public.approval_requests (status, created_at DESC);
CREATE INDEX approval_requests_initiator_idx ON public.approval_requests (initiator_id);

GRANT SELECT ON public.approval_requests TO authenticated;
GRANT ALL ON public.approval_requests TO service_role;

ALTER TABLE public.approval_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Initiators read own approval requests"
  ON public.approval_requests FOR SELECT TO authenticated
  USING (auth.uid() = initiator_id);

CREATE POLICY "Super admins read all approval requests"
  ON public.approval_requests FOR SELECT TO authenticated
  USING (private.has_role(auth.uid(), 'super_admin'));

CREATE OR REPLACE FUNCTION public.assert_approval_transition()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.status <> 'pending' THEN
      RAISE EXCEPTION 'ILLEGAL_TRANSITION: % -> %', OLD.status, NEW.status;
    END IF;
    IF NEW.status NOT IN ('approved','rejected','cancelled','expired') THEN
      RAISE EXCEPTION 'ILLEGAL_TRANSITION: % -> %', OLD.status, NEW.status;
    END IF;
    IF NEW.status = 'approved' THEN
      IF NEW.approver_id IS NULL THEN
        RAISE EXCEPTION 'APPROVER_REQUIRED';
      END IF;
      IF NEW.approver_id = NEW.initiator_id THEN
        RAISE EXCEPTION 'SELF_APPROVAL_FORBIDDEN';
      END IF;
      IF NEW.expires_at < now() THEN
        RAISE EXCEPTION 'REQUEST_EXPIRED';
      END IF;
    END IF;
    NEW.decided_at := COALESCE(NEW.decided_at, now());
  END IF;
  RETURN NEW;
END; $$;

REVOKE ALL ON FUNCTION public.assert_approval_transition() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.assert_approval_transition() TO service_role;

CREATE TRIGGER approval_requests_assert_transition
  BEFORE UPDATE ON public.approval_requests
  FOR EACH ROW EXECUTE FUNCTION public.assert_approval_transition();

CREATE TRIGGER approval_requests_set_updated_at
  BEFORE UPDATE ON public.approval_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();