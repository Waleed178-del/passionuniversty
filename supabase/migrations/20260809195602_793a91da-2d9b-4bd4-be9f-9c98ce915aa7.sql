-- 1. New enum value for early-stage applications
ALTER TYPE public.admission_status ADD VALUE IF NOT EXISTS 'draft';

-- 2. Comprehensive identity payload on the admission record
ALTER TABLE public.admissions
  ADD COLUMN IF NOT EXISTS gender varchar(20),
  ADD COLUMN IF NOT EXISTS nationality varchar(100),
  ADD COLUMN IF NOT EXISTS physical_address text,
  ADD COLUMN IF NOT EXISTS emergency_contact_name varchar(150),
  ADD COLUMN IF NOT EXISTS emergency_contact_phone varchar(40),
  ADD COLUMN IF NOT EXISTS emergency_contact_relation varchar(60),
  ADD COLUMN IF NOT EXISTS previous_institution varchar(200),
  ADD COLUMN IF NOT EXISTS high_school_gpa numeric(5,2);

ALTER TABLE public.admissions
  DROP CONSTRAINT IF EXISTS admissions_high_school_gpa_range;
ALTER TABLE public.admissions
  ADD CONSTRAINT admissions_high_school_gpa_range
  CHECK (high_school_gpa IS NULL OR (high_school_gpa >= 0 AND high_school_gpa <= 100));

-- 3. Students may edit their own application only while it is still editable.
--    Enum comparison goes through text so the new 'draft' label is usable in the
--    same migration that introduces it.
DROP POLICY IF EXISTS "Applicants respond to own offer" ON public.admissions;
CREATE POLICY "Applicants edit own editable admission"
  ON public.admissions FOR UPDATE TO authenticated
  USING (
    private.owns_student_row(auth.uid(), student_id)
    AND status::text IN ('submitted', 'draft')
  )
  WITH CHECK (
    private.owns_student_row(auth.uid(), student_id)
    AND status::text IN ('submitted', 'draft')
  );

-- 4. Verification lifecycle for uploaded documentary evidence
ALTER TABLE public.student_documents
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'pending_verification';
ALTER TABLE public.student_documents
  DROP CONSTRAINT IF EXISTS student_documents_status_check;
ALTER TABLE public.student_documents
  ADD CONSTRAINT student_documents_status_check
  CHECK (status IN ('pending_verification', 'verified', 'rejected'));