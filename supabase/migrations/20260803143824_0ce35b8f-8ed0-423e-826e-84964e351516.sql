-- 1. Central rate-limit ledger (service-role only)
CREATE TABLE public.rate_limit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bucket text NOT NULL,
  subject text NOT NULL,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  weight integer NOT NULL DEFAULT 1,
  metadata jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX rate_limit_events_lookup_idx
  ON public.rate_limit_events (bucket, subject, created_at DESC);

GRANT ALL ON public.rate_limit_events TO service_role;
ALTER TABLE public.rate_limit_events ENABLE ROW LEVEL SECURITY;
-- No anon/authenticated grants and no policies: only the service role touches this.

-- 2. MFA recovery codes (hashed, service-role writes only)
CREATE TABLE public.mfa_recovery_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  code_hash text NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX mfa_recovery_codes_user_hash_idx
  ON public.mfa_recovery_codes (user_id, code_hash);

GRANT SELECT ON public.mfa_recovery_codes TO authenticated;
GRANT ALL ON public.mfa_recovery_codes TO service_role;
ALTER TABLE public.mfa_recovery_codes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own recovery codes"
  ON public.mfa_recovery_codes FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

-- 3. Locked exam attempts are immutable for students
DROP POLICY IF EXISTS "Students update own unlocked attempts" ON public.exam_attempts;
CREATE POLICY "Students update own unlocked attempts"
  ON public.exam_attempts FOR UPDATE TO authenticated
  USING (
    student_id IN (SELECT students.id FROM public.students WHERE students.user_id = auth.uid())
    AND submitted_at IS NULL
    AND locked = false
    AND EXISTS (
      SELECT 1 FROM public.exams e
      WHERE e.id = exam_attempts.exam_id
        AND (e.starts_at IS NULL OR e.starts_at <= now())
        AND (e.ends_at IS NULL OR e.ends_at >= now())
    )
  )
  WITH CHECK (
    student_id IN (SELECT students.id FROM public.students WHERE students.user_id = auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.exams e
      WHERE e.id = exam_attempts.exam_id
        AND (e.starts_at IS NULL OR e.starts_at <= now())
        AND (e.ends_at IS NULL OR e.ends_at >= now())
    )
  );

-- 4. mfa_enabled may only be changed by trusted server code
CREATE OR REPLACE FUNCTION public.protect_profile_mfa_flag()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.mfa_enabled IS DISTINCT FROM OLD.mfa_enabled
     AND current_setting('role', true) <> 'service_role'
     AND auth.role() <> 'service_role' THEN
    NEW.mfa_enabled := OLD.mfa_enabled;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_protect_mfa_flag ON public.profiles;
CREATE TRIGGER profiles_protect_mfa_flag
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_mfa_flag();