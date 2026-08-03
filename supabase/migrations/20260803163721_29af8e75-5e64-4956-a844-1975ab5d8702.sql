-- 1. CMS pages: type, publishing metadata, SEO
CREATE TYPE public.cms_page_type AS ENUM ('page', 'news');

ALTER TABLE public.cms_pages
  ADD COLUMN IF NOT EXISTS type public.cms_page_type NOT NULL DEFAULT 'page',
  ADD COLUMN IF NOT EXISTS published_at timestamptz,
  ADD COLUMN IF NOT EXISTS excerpt_ar text,
  ADD COLUMN IF NOT EXISTS excerpt_en text,
  ADD COLUMN IF NOT EXISTS meta_title_ar text,
  ADD COLUMN IF NOT EXISTS meta_title_en text,
  ADD COLUMN IF NOT EXISTS meta_description_ar text,
  ADD COLUMN IF NOT EXISTS meta_description_en text,
  ADD COLUMN IF NOT EXISTS featured_image_url text,
  ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

UPDATE public.cms_pages SET published_at = COALESCE(published_at, updated_at) WHERE is_published;

CREATE INDEX IF NOT EXISTS cms_pages_type_published_idx
  ON public.cms_pages (type, is_published, published_at DESC);

GRANT SELECT ON public.cms_pages TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cms_pages TO authenticated;
GRANT ALL ON public.cms_pages TO service_role;

DROP POLICY IF EXISTS "Public can read published cms pages" ON public.cms_pages;
CREATE POLICY "Public can read published cms pages"
  ON public.cms_pages FOR SELECT TO anon
  USING (is_published);

-- 2. Course content: unit / week grouping label
ALTER TABLE public.course_content
  ADD COLUMN IF NOT EXISTS unit text;

-- 3. Interview scheduling
CREATE TYPE public.interview_mode AS ENUM ('in_person', 'online');
CREATE TYPE public.interview_status AS ENUM ('scheduled', 'completed', 'cancelled');
CREATE TYPE public.interview_result AS ENUM ('pass', 'fail', 'inconclusive');

CREATE TABLE public.interview_slots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  interviewer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  mode public.interview_mode NOT NULL DEFAULT 'online',
  location_or_url text,
  is_available boolean NOT NULL DEFAULT true,
  booked_by_student_id uuid REFERENCES public.students(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.interview_slots TO authenticated;
GRANT ALL ON public.interview_slots TO service_role;
ALTER TABLE public.interview_slots ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff manage interview slots"
  ON public.interview_slots FOR ALL TO authenticated
  USING (private.is_registrar(auth.uid()) OR interviewer_id = auth.uid())
  WITH CHECK (private.is_registrar(auth.uid()) OR interviewer_id = auth.uid());

CREATE POLICY "Applicants read open or own slots"
  ON public.interview_slots FOR SELECT TO authenticated
  USING (
    (is_available AND booked_by_student_id IS NULL AND starts_at > now())
    OR (booked_by_student_id IS NOT NULL AND private.owns_student_row(auth.uid(), booked_by_student_id))
  );

CREATE POLICY "Applicants book an open slot"
  ON public.interview_slots FOR UPDATE TO authenticated
  USING (is_available AND booked_by_student_id IS NULL AND starts_at > now())
  WITH CHECK (booked_by_student_id IS NOT NULL AND private.owns_student_row(auth.uid(), booked_by_student_id));

CREATE TRIGGER interview_slots_set_updated_at
  BEFORE UPDATE ON public.interview_slots
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.interviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admission_id uuid REFERENCES public.admissions(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  slot_id uuid REFERENCES public.interview_slots(id) ON DELETE SET NULL,
  interviewer_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz,
  mode public.interview_mode NOT NULL DEFAULT 'online',
  location_or_url text,
  notes text,
  result public.interview_result,
  status public.interview_status NOT NULL DEFAULT 'scheduled',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS interviews_student_idx ON public.interviews (student_id, starts_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.interviews TO authenticated;
GRANT ALL ON public.interviews TO service_role;
ALTER TABLE public.interviews ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff and interviewers manage interviews"
  ON public.interviews FOR ALL TO authenticated
  USING (private.is_registrar(auth.uid()) OR interviewer_id = auth.uid())
  WITH CHECK (private.is_registrar(auth.uid()) OR interviewer_id = auth.uid());

CREATE POLICY "Applicants read own interviews"
  ON public.interviews FOR SELECT TO authenticated
  USING (private.owns_student_row(auth.uid(), student_id));

CREATE POLICY "Applicants create own interview from slot"
  ON public.interviews FOR INSERT TO authenticated
  WITH CHECK (private.owns_student_row(auth.uid(), student_id));

CREATE TRIGGER interviews_set_updated_at
  BEFORE UPDATE ON public.interviews
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Admissions: decisions and conditional offers
CREATE TYPE public.admission_decision AS ENUM ('admit', 'reject', 'conditional');
CREATE TYPE public.offer_response AS ENUM ('accepted', 'declined');

ALTER TABLE public.admissions
  ADD COLUMN IF NOT EXISTS decision public.admission_decision,
  ADD COLUMN IF NOT EXISTS decision_reason text,
  ADD COLUMN IF NOT EXISTS conditions text,
  ADD COLUMN IF NOT EXISTS offer_response public.offer_response,
  ADD COLUMN IF NOT EXISTS offer_responded_at timestamptz;

DROP POLICY IF EXISTS "Applicants respond to own offer" ON public.admissions;
CREATE POLICY "Applicants respond to own offer"
  ON public.admissions FOR UPDATE TO authenticated
  USING (private.owns_student_row(auth.uid(), student_id))
  WITH CHECK (private.owns_student_row(auth.uid(), student_id));