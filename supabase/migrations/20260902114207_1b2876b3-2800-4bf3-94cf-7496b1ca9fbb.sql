ALTER TYPE public.admission_status ADD VALUE IF NOT EXISTS 'deferred';

CREATE SEQUENCE IF NOT EXISTS public.admissions_application_no_seq;

ALTER TABLE public.admissions
  ADD COLUMN IF NOT EXISTS application_no bigint,
  ADD COLUMN IF NOT EXISTS applicant_full_name text,
  ADD COLUMN IF NOT EXISTS applicant_email text,
  ADD COLUMN IF NOT EXISTS applicant_phone text,
  ADD COLUMN IF NOT EXISTS applicant_national_id text,
  ADD COLUMN IF NOT EXISTS program_id uuid REFERENCES public.programs(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS term_id uuid REFERENCES public.academic_terms(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'public',
  ADD COLUMN IF NOT EXISTS created_by uuid,
  ADD COLUMN IF NOT EXISTS provisioned_user_id uuid,
  ADD COLUMN IF NOT EXISTS provisioned_student_id uuid REFERENCES public.students(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS provisioned_at timestamptz;

ALTER TABLE public.admissions ALTER COLUMN student_id DROP NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'admissions_source_check') THEN
    ALTER TABLE public.admissions
      ADD CONSTRAINT admissions_source_check CHECK (source IN ('public', 'staff'));
  END IF;
END $$;

-- Number existing rows in submission order, then continue the sequence after them.
WITH ordered AS (
  SELECT id, row_number() OVER (ORDER BY created_at, id) AS n
  FROM public.admissions
  WHERE application_no IS NULL
)
UPDATE public.admissions a
SET application_no = ordered.n
FROM ordered
WHERE a.id = ordered.id;

SELECT setval(
  'public.admissions_application_no_seq',
  GREATEST((SELECT COALESCE(MAX(application_no), 0) FROM public.admissions), 1)
);

ALTER TABLE public.admissions
  ALTER COLUMN application_no SET DEFAULT nextval('public.admissions_application_no_seq');

UPDATE public.admissions SET application_no = nextval('public.admissions_application_no_seq')
WHERE application_no IS NULL;

ALTER TABLE public.admissions ALTER COLUMN application_no SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS admissions_application_no_key
  ON public.admissions (application_no);

-- Carry the applicant's identity onto the application itself so the CRM no
-- longer depends on an account existing.
UPDATE public.admissions a
SET applicant_full_name = COALESCE(a.applicant_full_name, p.full_name_en, p.full_name_ar),
    applicant_email = COALESCE(a.applicant_email, p.email),
    applicant_phone = COALESCE(a.applicant_phone, p.phone),
    applicant_national_id = COALESCE(a.applicant_national_id, s.national_id),
    program_id = COALESCE(a.program_id, s.program_id),
    provisioned_user_id = COALESCE(a.provisioned_user_id, s.user_id),
    provisioned_student_id = COALESCE(a.provisioned_student_id, s.id),
    source = 'public'
FROM public.students s
JOIN public.profiles p ON p.id = s.user_id
WHERE a.student_id = s.id;

CREATE INDEX IF NOT EXISTS admissions_status_created_idx
  ON public.admissions (status, created_at DESC);

CREATE OR REPLACE FUNCTION private.is_admissions_officer(_uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _uid
      AND role IN ('super_admin', 'admin', 'registrar', 'student_affairs')
  )
$$;

REVOKE ALL ON FUNCTION private.is_admissions_officer(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.is_admissions_officer(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION private.is_admissions_officer(uuid) TO authenticated;

DROP POLICY IF EXISTS "Admissions officers manage applications" ON public.admissions;
CREATE POLICY "Admissions officers manage applications" ON public.admissions
  FOR ALL TO authenticated
  USING (private.is_admissions_officer(auth.uid()))
  WITH CHECK (private.is_admissions_officer(auth.uid()));

DROP POLICY IF EXISTS "Students read own admissions" ON public.admissions;
CREATE POLICY "Students read own admissions" ON public.admissions
  FOR SELECT TO authenticated
  USING (
    (student_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.students s
      WHERE s.id = admissions.student_id AND s.user_id = auth.uid()
    ))
    OR provisioned_user_id = auth.uid()
  );