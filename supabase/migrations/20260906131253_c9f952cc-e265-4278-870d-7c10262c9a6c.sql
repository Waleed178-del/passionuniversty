
CREATE TYPE public.alumni_contact_channel AS ENUM ('email','phone','event','survey','other');

CREATE OR REPLACE FUNCTION private.is_alumni_officer(_uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT private.has_role(_uid,'super_admin')
      OR private.has_role(_uid,'admin')
      OR private.has_role(_uid,'registrar')
      OR private.has_role(_uid,'student_affairs');
$$;

CREATE TABLE public.alumni (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL UNIQUE REFERENCES public.students(id) ON DELETE CASCADE,
  user_id uuid,
  graduation_year integer NOT NULL,
  program_id uuid REFERENCES public.programs(id) ON DELETE SET NULL,
  contact_email text,
  contact_phone text,
  city text,
  country text,
  linkedin_url text,
  contact_consent boolean NOT NULL DEFAULT false,
  consent_updated_at timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX alumni_year_idx ON public.alumni (graduation_year);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.alumni TO authenticated;
GRANT ALL ON public.alumni TO service_role;
ALTER TABLE public.alumni ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Alumni office manages graduates" ON public.alumni
  FOR ALL TO authenticated
  USING (private.is_alumni_officer(auth.uid()))
  WITH CHECK (private.is_alumni_officer(auth.uid()));
CREATE POLICY "Graduates read own record" ON public.alumni
  FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Graduates update own contact details" ON public.alumni
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE TABLE public.alumni_employment (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  alumni_id uuid NOT NULL REFERENCES public.alumni(id) ON DELETE CASCADE,
  employer text NOT NULL,
  job_title text NOT NULL,
  sector text,
  country text,
  related_to_study boolean NOT NULL DEFAULT true,
  started_on date NOT NULL,
  ended_on date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX alumni_employment_one_current
  ON public.alumni_employment (alumni_id) WHERE ended_on IS NULL;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.alumni_employment TO authenticated;
GRANT ALL ON public.alumni_employment TO service_role;
ALTER TABLE public.alumni_employment ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Alumni office manages employment" ON public.alumni_employment
  FOR ALL TO authenticated
  USING (private.is_alumni_officer(auth.uid()))
  WITH CHECK (private.is_alumni_officer(auth.uid()));
CREATE POLICY "Graduates read own employment" ON public.alumni_employment
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.alumni a WHERE a.id = alumni_id AND a.user_id = auth.uid()));

CREATE TABLE public.alumni_further_study (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  alumni_id uuid NOT NULL REFERENCES public.alumni(id) ON DELETE CASCADE,
  institution text NOT NULL,
  qualification text NOT NULL,
  field text,
  started_on date NOT NULL,
  ended_on date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.alumni_further_study TO authenticated;
GRANT ALL ON public.alumni_further_study TO service_role;
ALTER TABLE public.alumni_further_study ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Alumni office manages further study" ON public.alumni_further_study
  FOR ALL TO authenticated
  USING (private.is_alumni_officer(auth.uid()))
  WITH CHECK (private.is_alumni_officer(auth.uid()));
CREATE POLICY "Graduates read own further study" ON public.alumni_further_study
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.alumni a WHERE a.id = alumni_id AND a.user_id = auth.uid()));

CREATE TABLE public.alumni_outreach (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  alumni_id uuid NOT NULL REFERENCES public.alumni(id) ON DELETE CASCADE,
  channel public.alumni_contact_channel NOT NULL,
  contacted_at timestamptz NOT NULL DEFAULT now(),
  contacted_by uuid,
  summary text NOT NULL,
  response text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.alumni_outreach TO authenticated;
GRANT ALL ON public.alumni_outreach TO service_role;
ALTER TABLE public.alumni_outreach ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Alumni office manages outreach" ON public.alumni_outreach
  FOR ALL TO authenticated
  USING (private.is_alumni_officer(auth.uid()))
  WITH CHECK (private.is_alumni_officer(auth.uid()));

CREATE TRIGGER alumni_updated_at BEFORE UPDATE ON public.alumni
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER alumni_employment_updated_at BEFORE UPDATE ON public.alumni_employment
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER alumni_further_study_updated_at BEFORE UPDATE ON public.alumni_further_study
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER alumni_outreach_updated_at BEFORE UPDATE ON public.alumni_outreach
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.validate_alumni_dates()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.ended_on IS NOT NULL AND NEW.ended_on < NEW.started_on THEN
    RAISE EXCEPTION 'The end date cannot be before the start date.';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.validate_alumni_dates() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER validate_alumni_employment_dates
  BEFORE INSERT OR UPDATE ON public.alumni_employment
  FOR EACH ROW EXECUTE FUNCTION public.validate_alumni_dates();
CREATE TRIGGER validate_alumni_further_study_dates
  BEFORE INSERT OR UPDATE ON public.alumni_further_study
  FOR EACH ROW EXECUTE FUNCTION public.validate_alumni_dates();

CREATE OR REPLACE FUNCTION public.enforce_alumni_consent()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  consented boolean;
BEGIN
  SELECT a.contact_consent INTO consented FROM public.alumni a WHERE a.id = NEW.alumni_id;
  IF NOT COALESCE(consented, false) THEN
    RAISE EXCEPTION 'This graduate has not consented to being contacted.';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.enforce_alumni_consent() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER enforce_alumni_consent
  BEFORE INSERT ON public.alumni_outreach
  FOR EACH ROW EXECUTE FUNCTION public.enforce_alumni_consent();

CREATE OR REPLACE FUNCTION public.stamp_alumni_consent()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'INSERT' OR NEW.contact_consent IS DISTINCT FROM OLD.contact_consent THEN
    NEW.consent_updated_at := now();
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.stamp_alumni_consent() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER stamp_alumni_consent
  BEFORE INSERT OR UPDATE ON public.alumni
  FOR EACH ROW EXECUTE FUNCTION public.stamp_alumni_consent();
