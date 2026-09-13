ALTER TABLE public.admissions
  ADD COLUMN IF NOT EXISTS first_name_ar text,
  ADD COLUMN IF NOT EXISTS first_name_en text,
  ADD COLUMN IF NOT EXISTS last_name_ar text,
  ADD COLUMN IF NOT EXISTS last_name_en text,
  ADD COLUMN IF NOT EXISTS father_name_ar text,
  ADD COLUMN IF NOT EXISTS father_name_en text,
  ADD COLUMN IF NOT EXISTS mother_name_ar text,
  ADD COLUMN IF NOT EXISTS mother_name_en text,
  ADD COLUMN IF NOT EXISTS passport_no text,
  ADD COLUMN IF NOT EXISTS prior_certificate_level text,
  ADD COLUMN IF NOT EXISTS prior_certificate_issuer text,
  ADD COLUMN IF NOT EXISTS prior_certificate_college text,
  ADD COLUMN IF NOT EXISTS prior_certificate_specialization text,
  ADD COLUMN IF NOT EXISTS prior_certificate_date date,
  ADD COLUMN IF NOT EXISTS prior_certificate_average numeric(6,2),
  ADD COLUMN IF NOT EXISTS target_degree_level text,
  ADD COLUMN IF NOT EXISTS target_faculty_id uuid REFERENCES public.faculties(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS target_specialization_other text;

ALTER TABLE public.admissions
  DROP CONSTRAINT IF EXISTS admissions_prior_certificate_level_check;
ALTER TABLE public.admissions
  ADD CONSTRAINT admissions_prior_certificate_level_check
  CHECK (prior_certificate_level IS NULL OR prior_certificate_level IN (
    'institute','diploma','bachelor','academic_master','professional_master',
    'academic_doctorate','professional_doctorate'));

ALTER TABLE public.admissions
  DROP CONSTRAINT IF EXISTS admissions_target_degree_level_check;
ALTER TABLE public.admissions
  ADD CONSTRAINT admissions_target_degree_level_check
  CHECK (target_degree_level IS NULL OR target_degree_level IN (
    'preliminary_diploma','bachelor','master_qualification','academic_master',
    'doctorate_qualification','academic_doctorate'));

ALTER TABLE public.admissions
  DROP CONSTRAINT IF EXISTS admissions_prior_certificate_average_range;
ALTER TABLE public.admissions
  ADD CONSTRAINT admissions_prior_certificate_average_range
  CHECK (prior_certificate_average IS NULL OR (prior_certificate_average >= 0 AND prior_certificate_average <= 100));