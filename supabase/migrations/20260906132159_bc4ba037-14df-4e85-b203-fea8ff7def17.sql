CREATE TYPE public.survey_kind AS ENUM ('course_feedback', 'graduate');
CREATE TYPE public.survey_question_kind AS ENUM ('rating', 'single_choice', 'multi_choice', 'text');

CREATE OR REPLACE FUNCTION private.is_survey_officer(_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT private.has_role(_uid, 'super_admin'::public.app_role)
      OR private.has_role(_uid, 'admin'::public.app_role)
      OR private.has_role(_uid, 'registrar'::public.app_role)
      OR private.has_role(_uid, 'student_affairs'::public.app_role)
      OR private.has_role(_uid, 'dean'::public.app_role);
$$;
REVOKE EXECUTE ON FUNCTION private.is_survey_officer(uuid) FROM PUBLIC, anon, authenticated;

CREATE TABLE public.survey_forms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind public.survey_kind NOT NULL,
  title_ar text NOT NULL,
  title_en text NOT NULL,
  intro_ar text,
  intro_en text,
  term_id uuid REFERENCES public.academic_terms(id) ON DELETE SET NULL,
  opens_at timestamptz NOT NULL DEFAULT now(),
  closes_at timestamptz,
  is_published boolean NOT NULL DEFAULT false,
  min_responses integer NOT NULL DEFAULT 5 CHECK (min_responses >= 3),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.survey_forms TO authenticated;
GRANT ALL ON public.survey_forms TO service_role;
ALTER TABLE public.survey_forms ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in users read published surveys" ON public.survey_forms
  FOR SELECT TO authenticated USING (is_published OR private.is_survey_officer(auth.uid()));
CREATE POLICY "Survey officers manage surveys" ON public.survey_forms
  FOR ALL TO authenticated USING (private.is_survey_officer(auth.uid()))
  WITH CHECK (private.is_survey_officer(auth.uid()));
CREATE TRIGGER survey_forms_touch BEFORE UPDATE ON public.survey_forms
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.survey_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  form_id uuid NOT NULL REFERENCES public.survey_forms(id) ON DELETE CASCADE,
  ordinal integer NOT NULL,
  kind public.survey_question_kind NOT NULL,
  prompt_ar text NOT NULL,
  prompt_en text NOT NULL,
  options jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_required boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (form_id, ordinal)
);
GRANT SELECT ON public.survey_questions TO authenticated;
GRANT ALL ON public.survey_questions TO service_role;
ALTER TABLE public.survey_questions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in users read questions of published surveys" ON public.survey_questions
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM public.survey_forms f WHERE f.id = form_id AND (f.is_published OR private.is_survey_officer(auth.uid())))
  );
CREATE POLICY "Survey officers manage questions" ON public.survey_questions
  FOR ALL TO authenticated USING (private.is_survey_officer(auth.uid()))
  WITH CHECK (private.is_survey_officer(auth.uid()));
CREATE TRIGGER survey_questions_touch BEFORE UPDATE ON public.survey_questions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.survey_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  form_id uuid NOT NULL REFERENCES public.survey_forms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id uuid REFERENCES public.courses(id) ON DELETE CASCADE,
  has_responded boolean NOT NULL DEFAULT false,
  responded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (form_id, user_id, course_id)
);
CREATE INDEX survey_invitations_user_idx ON public.survey_invitations (user_id, has_responded);
GRANT SELECT ON public.survey_invitations TO authenticated;
GRANT ALL ON public.survey_invitations TO service_role;
ALTER TABLE public.survey_invitations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own survey invitations" ON public.survey_invitations
  FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE TABLE public.survey_responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  form_id uuid NOT NULL REFERENCES public.survey_forms(id) ON DELETE CASCADE,
  course_id uuid REFERENCES public.courses(id) ON DELETE SET NULL,
  submitted_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX survey_responses_form_idx ON public.survey_responses (form_id, course_id);
GRANT ALL ON public.survey_responses TO service_role;
ALTER TABLE public.survey_responses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "No direct access to survey responses" ON public.survey_responses
  FOR SELECT TO authenticated USING (false);

CREATE TABLE public.survey_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  response_id uuid NOT NULL REFERENCES public.survey_responses(id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES public.survey_questions(id) ON DELETE CASCADE,
  rating integer CHECK (rating IS NULL OR (rating BETWEEN 1 AND 5)),
  choices text[] NOT NULL DEFAULT '{}',
  text_value text,
  UNIQUE (response_id, question_id)
);
GRANT ALL ON public.survey_answers TO service_role;
ALTER TABLE public.survey_answers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "No direct access to survey answers" ON public.survey_answers
  FOR SELECT TO authenticated USING (false);