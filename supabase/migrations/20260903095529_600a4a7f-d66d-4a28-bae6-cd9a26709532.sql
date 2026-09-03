-- Phase 1: national ID protection storage.
-- Ciphertext + keyed fingerprint live next to the (soon dropped) plaintext so the
-- rollout can dual-write, verify, then switch reads before anything is destroyed.

ALTER TABLE public.students
  ADD COLUMN IF NOT EXISTS national_id_enc text,
  ADD COLUMN IF NOT EXISTS national_id_hash text,
  ADD COLUMN IF NOT EXISTS national_id_last4 text,
  ADD COLUMN IF NOT EXISTS national_id_keyver smallint NOT NULL DEFAULT 1;

ALTER TABLE public.admissions
  ADD COLUMN IF NOT EXISTS applicant_national_id_enc text,
  ADD COLUMN IF NOT EXISTS applicant_national_id_hash text,
  ADD COLUMN IF NOT EXISTS applicant_national_id_last4 text,
  ADD COLUMN IF NOT EXISTS applicant_national_id_keyver smallint NOT NULL DEFAULT 1;

ALTER TABLE public.instructor_applications
  ADD COLUMN IF NOT EXISTS national_id_enc text,
  ADD COLUMN IF NOT EXISTS national_id_hash text,
  ADD COLUMN IF NOT EXISTS national_id_last4 text,
  ADD COLUMN IF NOT EXISTS national_id_keyver smallint NOT NULL DEFAULT 1;

ALTER TABLE public.national_id_registry
  ADD COLUMN IF NOT EXISTS national_id_hash text;

CREATE UNIQUE INDEX IF NOT EXISTS students_national_id_hash_uq
  ON public.students (national_id_hash) WHERE national_id_hash IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS instructor_applications_national_id_hash_uq
  ON public.instructor_applications (national_id_hash) WHERE national_id_hash IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS national_id_registry_hash_uq
  ON public.national_id_registry (national_id_hash) WHERE national_id_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS students_national_id_last4_idx
  ON public.students (national_id_last4) WHERE national_id_last4 IS NOT NULL;
CREATE INDEX IF NOT EXISTS admissions_applicant_national_id_hash_idx
  ON public.admissions (applicant_national_id_hash) WHERE applicant_national_id_hash IS NOT NULL;

-- Accountability over decryption: every reveal of a full identifier is recorded.
CREATE TABLE IF NOT EXISTS public.national_id_access_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid,
  subject_kind text NOT NULL,
  subject_id uuid,
  purpose text NOT NULL,
  subject_count integer NOT NULL DEFAULT 1,
  correlation_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.national_id_access_log TO authenticated;
GRANT ALL ON public.national_id_access_log TO service_role;
ALTER TABLE public.national_id_access_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Officers read national id access log"
  ON public.national_id_access_log FOR SELECT TO authenticated
  USING (
    private.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR private.has_role(auth.uid(), 'registrar'::public.app_role)
    OR private.has_role(auth.uid(), 'student_affairs'::public.app_role)
  );

CREATE INDEX IF NOT EXISTS national_id_access_log_created_idx
  ON public.national_id_access_log (created_at DESC);