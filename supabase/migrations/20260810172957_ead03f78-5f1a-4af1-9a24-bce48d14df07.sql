-- Enums
CREATE TYPE public.intake_status AS ENUM ('pending','approved','rejected');
CREATE TYPE public.competency_code AS ENUM ('management','marketing_sales','software_engineering','database_systems','networking_infrastructure');
CREATE TYPE public.intake_file_category AS ENUM ('profile_photo','national_id_scan','academic_certificate','experience_certificate','resume');

-- Reviewer helper
CREATE OR REPLACE FUNCTION public.is_intake_reviewer(_uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT private.has_role(_uid,'super_admin')
      OR private.has_role(_uid,'staff')
      OR private.has_role(_uid,'student_affairs')
      OR private.has_role(_uid,'registrar')
      OR private.has_role(_uid,'department_head')
      OR private.has_role(_uid,'dean');
$$;
REVOKE ALL ON FUNCTION public.is_intake_reviewer(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_intake_reviewer(uuid) TO authenticated, service_role;

-- 1. National ID registry (cross-table uniqueness authority)
CREATE TABLE public.national_id_registry (
  national_id_normalized text PRIMARY KEY,
  owner_kind text NOT NULL CHECK (owner_kind IN ('instructor_application','student')),
  owner_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.national_id_registry TO service_role;
ALTER TABLE public.national_id_registry ENABLE ROW LEVEL SECURITY;
CREATE POLICY "registry service only" ON public.national_id_registry
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 2. Instructor applications
CREATE TABLE public.instructor_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  phone text NOT NULL,
  email text NOT NULL,
  national_id text NOT NULL,
  national_id_normalized text GENERATED ALWAYS AS
    (upper(regexp_replace(national_id, '[^a-zA-Z0-9]', '', 'g'))) STORED,
  competencies public.competency_code[] NOT NULL
    CHECK (array_length(competencies, 1) >= 1),
  status public.intake_status NOT NULL DEFAULT 'pending',
  reference_code text NOT NULL UNIQUE,
  directory_handle text UNIQUE,
  decided_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  decided_at timestamptz,
  review_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX instructor_applications_user_idx ON public.instructor_applications (user_id);
CREATE INDEX instructor_applications_status_idx ON public.instructor_applications (status, created_at DESC);

GRANT SELECT, INSERT ON public.instructor_applications TO authenticated;
GRANT UPDATE (status, decided_by, decided_at, review_note, updated_at) ON public.instructor_applications TO authenticated;
GRANT ALL ON public.instructor_applications TO service_role;
ALTER TABLE public.instructor_applications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "applicant reads own application" ON public.instructor_applications
  FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "applicant creates own application" ON public.instructor_applications
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND status = 'pending');
CREATE POLICY "reviewers read all applications" ON public.instructor_applications
  FOR SELECT TO authenticated USING (public.is_intake_reviewer(auth.uid()));
CREATE POLICY "reviewers decide applications" ON public.instructor_applications
  FOR UPDATE TO authenticated
  USING (public.is_intake_reviewer(auth.uid()))
  WITH CHECK (public.is_intake_reviewer(auth.uid()));

CREATE TRIGGER instructor_applications_set_updated_at
  BEFORE UPDATE ON public.instructor_applications
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Application files
CREATE TABLE public.instructor_application_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL REFERENCES public.instructor_applications(id) ON DELETE CASCADE,
  category public.intake_file_category NOT NULL,
  original_filename text NOT NULL,
  storage_ref text NOT NULL,
  mime_type text NOT NULL,
  size_bytes bigint NOT NULL CHECK (size_bytes > 0),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX instructor_application_files_app_idx ON public.instructor_application_files (application_id);

GRANT SELECT, INSERT ON public.instructor_application_files TO authenticated;
GRANT ALL ON public.instructor_application_files TO service_role;
ALTER TABLE public.instructor_application_files ENABLE ROW LEVEL SECURITY;

CREATE POLICY "applicant reads own application files" ON public.instructor_application_files
  FOR SELECT TO authenticated USING (EXISTS (
    SELECT 1 FROM public.instructor_applications a
    WHERE a.id = application_id AND a.user_id = auth.uid()
  ));
CREATE POLICY "applicant adds own application files" ON public.instructor_application_files
  FOR INSERT TO authenticated WITH CHECK (EXISTS (
    SELECT 1 FROM public.instructor_applications a
    WHERE a.id = application_id AND a.user_id = auth.uid()
  ));
CREATE POLICY "reviewers read all application files" ON public.instructor_application_files
  FOR SELECT TO authenticated USING (public.is_intake_reviewer(auth.uid()));

-- 4. Students: national ID
ALTER TABLE public.students ADD COLUMN national_id text;
ALTER TABLE public.students ADD COLUMN national_id_normalized text GENERATED ALWAYS AS
  (upper(regexp_replace(national_id, '[^a-zA-Z0-9]', '', 'g'))) STORED;