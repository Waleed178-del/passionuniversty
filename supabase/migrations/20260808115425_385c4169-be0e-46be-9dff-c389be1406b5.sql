-- Status of a profile data-change request.
DO $$ BEGIN
  CREATE TYPE public.data_change_status AS ENUM ('pending', 'approved', 'rejected', 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Which profile columns may ever be changed through the workflow.
DO $$ BEGIN
  CREATE TYPE public.profile_change_field AS ENUM ('full_name_ar', 'full_name_en', 'email');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---------------------------------------------------------------------------
-- Identity lock: the account holder cannot rewrite their own legal identity.
-- RLS WITH CHECK cannot see OLD, so the invariant lives in a trigger.
-- The approval RPC lifts the lock for one statement with a local GUC.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.protect_profile_identity_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  privileged boolean;
BEGIN
  IF current_setting('role', true) = 'service_role'
     OR auth.role() = 'service_role'
     OR current_setting('app.profile_change_approved', true) = 'on' THEN
    RETURN NEW;
  END IF;

  privileged :=
    private.has_role(auth.uid(), 'super_admin')
    OR private.has_role(auth.uid(), 'staff')
    OR private.has_role(auth.uid(), 'student_affairs');

  IF NOT privileged THEN
    NEW.full_name_ar := OLD.full_name_ar;
    NEW.full_name_en := OLD.full_name_en;
    NEW.email        := OLD.email;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_protect_identity_fields ON public.profiles;
CREATE TRIGGER profiles_protect_identity_fields
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.protect_profile_identity_fields();

-- ---------------------------------------------------------------------------
-- Change request ledger
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.data_change_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  field public.profile_change_field NOT NULL,
  current_value text,
  requested_value text NOT NULL,
  reason text,
  status public.data_change_status NOT NULL DEFAULT 'pending',
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  review_note text,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_dcr_user ON public.data_change_requests (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_dcr_status ON public.data_change_requests (status, created_at DESC);
-- One open request per field per user.
CREATE UNIQUE INDEX IF NOT EXISTS idx_dcr_one_pending
  ON public.data_change_requests (user_id, field)
  WHERE status = 'pending';

GRANT SELECT, INSERT, UPDATE ON public.data_change_requests TO authenticated;
GRANT ALL ON public.data_change_requests TO service_role;

ALTER TABLE public.data_change_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Own change requests readable"
  ON public.data_change_requests FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "Reviewers read all change requests"
  ON public.data_change_requests FOR SELECT TO authenticated
  USING (
    private.has_role(auth.uid(), 'super_admin')
    OR private.has_role(auth.uid(), 'staff')
    OR private.has_role(auth.uid(), 'student_affairs')
  );

CREATE POLICY "Own change requests insertable"
  ON public.data_change_requests FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND status = 'pending');

-- The holder may only withdraw a pending request; decisions go through the RPC.
CREATE POLICY "Own pending change requests cancellable"
  ON public.data_change_requests FOR UPDATE TO authenticated
  USING (user_id = auth.uid() AND status = 'pending')
  WITH CHECK (user_id = auth.uid() AND status = 'cancelled');

CREATE TRIGGER data_change_requests_set_updated_at
BEFORE UPDATE ON public.data_change_requests
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Atomic decision: profile write + status write + audit entry, one transaction.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.decide_profile_change(
  _request_id uuid,
  _approve boolean,
  _note text DEFAULT NULL
)
RETURNS public.data_change_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor uuid := auth.uid();
  req public.data_change_requests;
  old_value text;
BEGIN
  IF actor IS NULL THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  IF NOT (
    private.has_role(actor, 'super_admin')
    OR private.has_role(actor, 'staff')
    OR private.has_role(actor, 'student_affairs')
  ) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  SELECT * INTO req
  FROM public.data_change_requests
  WHERE id = _request_id
  FOR UPDATE;

  IF req.id IS NULL THEN
    RAISE EXCEPTION 'not_found';
  END IF;
  IF req.status <> 'pending' THEN
    RAISE EXCEPTION 'already_decided';
  END IF;

  IF _approve THEN
    PERFORM set_config('app.profile_change_approved', 'on', true);

    IF req.field = 'full_name_ar' THEN
      SELECT full_name_ar INTO old_value FROM public.profiles WHERE id = req.user_id;
      UPDATE public.profiles SET full_name_ar = req.requested_value WHERE id = req.user_id;
    ELSIF req.field = 'full_name_en' THEN
      SELECT full_name_en INTO old_value FROM public.profiles WHERE id = req.user_id;
      UPDATE public.profiles SET full_name_en = req.requested_value WHERE id = req.user_id;
    ELSIF req.field = 'email' THEN
      SELECT email INTO old_value FROM public.profiles WHERE id = req.user_id;
      UPDATE public.profiles SET email = req.requested_value WHERE id = req.user_id;
    END IF;

    PERFORM set_config('app.profile_change_approved', 'off', true);
  END IF;

  UPDATE public.data_change_requests
     SET status = CASE WHEN _approve THEN 'approved'::public.data_change_status
                       ELSE 'rejected'::public.data_change_status END,
         reviewed_by = actor,
         review_note = _note,
         decided_at = now()
   WHERE id = _request_id
   RETURNING * INTO req;

  INSERT INTO public.audit_log (actor_id, action, entity, entity_id, metadata)
  VALUES (
    actor,
    CASE WHEN _approve THEN 'profile.change.approve' ELSE 'profile.change.reject' END,
    'data_change_requests',
    _request_id,
    jsonb_build_object(
      'user_id', req.user_id,
      'field', req.field,
      'old_value', old_value,
      'new_value', req.requested_value,
      'note', _note
    )
  );

  RETURN req;
END;
$$;

REVOKE ALL ON FUNCTION public.decide_profile_change(uuid, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.decide_profile_change(uuid, boolean, text) TO authenticated, service_role;