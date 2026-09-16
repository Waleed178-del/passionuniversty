ALTER TABLE public.admissions
  ADD COLUMN IF NOT EXISTS guardian_full_name text,
  ADD COLUMN IF NOT EXISTS guardian_relation text,
  ADD COLUMN IF NOT EXISTS guardian_phone text,
  ADD COLUMN IF NOT EXISTS guardian_consent_at timestamptz,
  ADD COLUMN IF NOT EXISTS nomination_summary text,
  ADD COLUMN IF NOT EXISTS doc_portfolio_path text,
  ADD COLUMN IF NOT EXISTS review_identity_verified boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS review_documents_verified boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz,
  ADD COLUMN IF NOT EXISTS review_notes text;

COMMENT ON COLUMN public.admissions.guardian_consent_at IS 'When the guardian of an under-age applicant confirmed consent. Required for submitted applications where the applicant is under 18.';
COMMENT ON COLUMN public.admissions.doc_portfolio_path IS 'Private applicant-docs object path holding the honorary-nomination portfolio.';

CREATE OR REPLACE FUNCTION public.enforce_guardian_consent()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  age_years integer;
BEGIN
  IF NEW.submitted_at IS NULL OR NEW.date_of_birth IS NULL THEN
    RETURN NEW;
  END IF;

  age_years := date_part('year', age(COALESCE(NEW.submitted_at, now()), NEW.date_of_birth));

  IF age_years < 18 THEN
    IF COALESCE(btrim(NEW.guardian_full_name), '') = ''
       OR COALESCE(btrim(NEW.guardian_relation), '') = ''
       OR COALESCE(btrim(NEW.guardian_phone), '') = ''
       OR NEW.guardian_consent_at IS NULL THEN
      RAISE EXCEPTION 'guardian_consent_required';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS admissions_guardian_consent ON public.admissions;
CREATE TRIGGER admissions_guardian_consent
  BEFORE INSERT OR UPDATE ON public.admissions
  FOR EACH ROW EXECUTE FUNCTION public.enforce_guardian_consent();