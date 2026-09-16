ALTER TABLE public.admissions
  ADD COLUMN IF NOT EXISTS submitted_at timestamptz,
  ADD COLUMN IF NOT EXISTS doc_identity_path text,
  ADD COLUMN IF NOT EXISTS doc_certificate_path text,
  ADD COLUMN IF NOT EXISTS doc_photo_path text;

UPDATE public.admissions SET submitted_at = created_at WHERE submitted_at IS NULL;

ALTER TABLE public.admissions DROP CONSTRAINT IF EXISTS admissions_prior_certificate_level_check;
ALTER TABLE public.admissions ADD CONSTRAINT admissions_prior_certificate_level_check
  CHECK (
    prior_certificate_level IS NULL OR prior_certificate_level = ANY (ARRAY[
      'basic_education_9'::text,
      'general_secondary'::text,
      'institute'::text,
      'diploma'::text,
      'bachelor'::text,
      'academic_master'::text,
      'professional_master'::text,
      'academic_doctorate'::text,
      'professional_doctorate'::text
    ])
  );

ALTER TABLE public.admissions DROP CONSTRAINT IF EXISTS admissions_gender_check;
ALTER TABLE public.admissions ADD CONSTRAINT admissions_gender_check
  CHECK (gender IS NULL OR gender = ANY (ARRAY['male'::text, 'female'::text, 'other'::text]))
  NOT VALID;

ALTER TABLE public.admissions DROP CONSTRAINT IF EXISTS admissions_identity_present_check;
ALTER TABLE public.admissions ADD CONSTRAINT admissions_identity_present_check
  CHECK (applicant_national_id_hash IS NOT NULL OR passport_no IS NOT NULL)
  NOT VALID;

DROP POLICY IF EXISTS "applicant docs insert only" ON storage.objects;
CREATE POLICY "applicant docs insert only"
  ON storage.objects FOR INSERT TO anon, authenticated
  WITH CHECK (bucket_id = 'applicant-docs');

DROP POLICY IF EXISTS "applicant docs staff read" ON storage.objects;
CREATE POLICY "applicant docs staff read"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'applicant-docs' AND public.is_intake_reviewer(auth.uid()));

DROP POLICY IF EXISTS "applicant docs staff delete" ON storage.objects;
CREATE POLICY "applicant docs staff delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'applicant-docs' AND public.is_intake_reviewer(auth.uid()));