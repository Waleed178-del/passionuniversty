
CREATE TYPE public.app_role AS ENUM ('student','teacher','staff','trainer','company','super_admin');
CREATE TYPE public.admission_status AS ENUM ('submitted','under_review','conditional_accept','final_accept','rejected');
CREATE TYPE public.content_type AS ENUM ('text','file','video','mixed');
CREATE TYPE public.question_type AS ENUM ('mcq_single','mcq_multi','true_false','short_answer','essay');
CREATE TYPE public.question_difficulty AS ENUM ('easy','medium','hard');
CREATE TYPE public.request_type AS ENUM ('document','grade_objection','grievance','scholarship','other');
CREATE TYPE public.request_status AS ENUM ('open','in_review','approved','rejected','closed');
CREATE TYPE public.notification_source AS ENUM ('sis','lms','exams','requests','system','mail');

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  full_name_ar text,
  full_name_en text,
  avatar_url text,
  phone text,
  locale text NOT NULL DEFAULT 'ar',
  mfa_enabled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.roles_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  role app_role NOT NULL,
  resource text NOT NULL,
  action text NOT NULL,
  UNIQUE (role, resource, action)
);
GRANT SELECT ON public.roles_permissions TO authenticated;
GRANT ALL ON public.roles_permissions TO service_role;
ALTER TABLE public.roles_permissions ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role);
$$;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE TRIGGER profiles_set_updated_at BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name_ar, full_name_en)
  VALUES (NEW.id, NEW.email,
    NEW.raw_user_meta_data->>'full_name_ar',
    COALESCE(NEW.raw_user_meta_data->>'full_name_en', NEW.raw_user_meta_data->>'full_name'));
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'student');
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE POLICY "Users read own profile" ON public.profiles FOR SELECT TO authenticated USING (auth.uid() = id);
CREATE POLICY "Users update own profile" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
CREATE POLICY "Staff read all profiles" ON public.profiles FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'staff') OR public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "Users read own roles" ON public.user_roles FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Admins read all roles" ON public.user_roles FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'super_admin'));
CREATE POLICY "Admins manage roles" ON public.user_roles FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin')) WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "Authenticated read permissions" ON public.roles_permissions FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage permissions" ON public.roles_permissions FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin')) WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

CREATE TABLE public.faculties (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name_ar text NOT NULL, name_en text NOT NULL, code text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.faculties TO authenticated, anon;
GRANT ALL ON public.faculties TO service_role;
ALTER TABLE public.faculties ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public read faculties" ON public.faculties FOR SELECT TO authenticated, anon USING (true);
CREATE POLICY "Admins manage faculties" ON public.faculties FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin') OR public.has_role(auth.uid(),'staff'))
  WITH CHECK (public.has_role(auth.uid(),'super_admin') OR public.has_role(auth.uid(),'staff'));

CREATE TABLE public.programs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  faculty_id uuid NOT NULL REFERENCES public.faculties(id) ON DELETE CASCADE,
  name_ar text NOT NULL, name_en text NOT NULL, code text UNIQUE,
  degree_level text, created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.programs TO authenticated, anon;
GRANT ALL ON public.programs TO service_role;
ALTER TABLE public.programs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public read programs" ON public.programs FOR SELECT TO authenticated, anon USING (true);
CREATE POLICY "Admins manage programs" ON public.programs FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin') OR public.has_role(auth.uid(),'staff'))
  WITH CHECK (public.has_role(auth.uid(),'super_admin') OR public.has_role(auth.uid(),'staff'));

CREATE TABLE public.academic_terms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name_ar text NOT NULL, name_en text NOT NULL,
  start_date date NOT NULL, end_date date NOT NULL,
  is_active boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.academic_terms TO authenticated;
GRANT ALL ON public.academic_terms TO service_role;
ALTER TABLE public.academic_terms ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated read terms" ON public.academic_terms FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage terms" ON public.academic_terms FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin') OR public.has_role(auth.uid(),'staff'))
  WITH CHECK (public.has_role(auth.uid(),'super_admin') OR public.has_role(auth.uid(),'staff'));

CREATE TABLE public.courses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id uuid NOT NULL REFERENCES public.programs(id) ON DELETE CASCADE,
  code text NOT NULL, title_ar text NOT NULL, title_en text NOT NULL,
  description_ar text, description_en text,
  credits int NOT NULL DEFAULT 3,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (program_id, code)
);
GRANT SELECT ON public.courses TO authenticated;
GRANT ALL ON public.courses TO service_role;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated read courses" ON public.courses FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage courses" ON public.courses FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin') OR public.has_role(auth.uid(),'staff'))
  WITH CHECK (public.has_role(auth.uid(),'super_admin') OR public.has_role(auth.uid(),'staff'));

CREATE TABLE public.students (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  student_number text NOT NULL UNIQUE,
  program_id uuid REFERENCES public.programs(id) ON DELETE SET NULL,
  admission_status admission_status NOT NULL DEFAULT 'submitted',
  nationality text, academic_stage text, enrolled_at date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.students TO authenticated;
GRANT ALL ON public.students TO service_role;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER students_set_updated_at BEFORE UPDATE ON public.students FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE POLICY "Students read own record" ON public.students FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Staff read all students" ON public.students FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'super_admin') OR public.has_role(auth.uid(),'teacher'));
CREATE POLICY "Staff manage students" ON public.students FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'super_admin'))
  WITH CHECK (public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'super_admin'));

CREATE TABLE public.admissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  status admission_status NOT NULL DEFAULT 'submitted',
  decision_date timestamptz, notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.admissions TO authenticated;
GRANT ALL ON public.admissions TO service_role;
ALTER TABLE public.admissions ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER admissions_set_updated_at BEFORE UPDATE ON public.admissions FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE POLICY "Students read own admissions" ON public.admissions FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.students s WHERE s.id = admissions.student_id AND s.user_id = auth.uid()));
CREATE POLICY "Staff manage admissions" ON public.admissions FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'super_admin'))
  WITH CHECK (public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'super_admin'));

CREATE TABLE public.enrollments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  term_id uuid NOT NULL REFERENCES public.academic_terms(id) ON DELETE RESTRICT,
  grade numeric(5,2), grade_letter text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, course_id, term_id)
);
GRANT SELECT, INSERT, UPDATE ON public.enrollments TO authenticated;
GRANT ALL ON public.enrollments TO service_role;
ALTER TABLE public.enrollments ENABLE ROW LEVEL SECURITY;
CREATE INDEX enrollments_student_idx ON public.enrollments(student_id);
CREATE INDEX enrollments_course_term_idx ON public.enrollments(course_id, term_id);
CREATE POLICY "Students read own enrollments" ON public.enrollments FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.students s WHERE s.id = enrollments.student_id AND s.user_id = auth.uid()));
CREATE POLICY "Teachers read course enrollments" ON public.enrollments FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'teacher') OR public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'super_admin'));
CREATE POLICY "Staff manage enrollments" ON public.enrollments FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'super_admin'))
  WITH CHECK (public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'super_admin'));

CREATE TABLE public.course_instructors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  teacher_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  term_id uuid NOT NULL REFERENCES public.academic_terms(id) ON DELETE RESTRICT,
  UNIQUE (course_id, teacher_id, term_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.course_instructors TO authenticated;
GRANT ALL ON public.course_instructors TO service_role;
ALTER TABLE public.course_instructors ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated read instructors" ON public.course_instructors FOR SELECT TO authenticated USING (true);
CREATE POLICY "Staff manage instructors" ON public.course_instructors FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'super_admin'))
  WITH CHECK (public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'super_admin'));

CREATE TABLE public.transcripts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  generated_at timestamptz NOT NULL DEFAULT now(),
  snapshot_json jsonb NOT NULL
);
GRANT SELECT, INSERT ON public.transcripts TO authenticated;
GRANT ALL ON public.transcripts TO service_role;
ALTER TABLE public.transcripts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Students read own transcripts" ON public.transcripts FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.students s WHERE s.id = transcripts.student_id AND s.user_id = auth.uid()));
CREATE POLICY "Staff manage transcripts" ON public.transcripts FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'super_admin'))
  WITH CHECK (public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'super_admin'));

CREATE TABLE public.course_content (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  type content_type NOT NULL,
  title_ar text NOT NULL, title_en text,
  body text, file_url text, video_url text,
  "order" int NOT NULL DEFAULT 0,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.course_content TO authenticated;
GRANT ALL ON public.course_content TO service_role;
ALTER TABLE public.course_content ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Enrolled students read content" ON public.course_content FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.enrollments e JOIN public.students s ON s.id = e.student_id
            WHERE e.course_id = course_content.course_id AND s.user_id = auth.uid())
    OR public.has_role(auth.uid(),'teacher') OR public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'super_admin')
  );
CREATE POLICY "Teachers manage content" ON public.course_content FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'teacher') OR public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'super_admin'))
  WITH CHECK (public.has_role(auth.uid(),'teacher') OR public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'super_admin'));

CREATE TABLE public.assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  title_ar text NOT NULL, title_en text, description text,
  due_date timestamptz NOT NULL,
  max_score numeric(6,2) NOT NULL DEFAULT 100,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.assignments TO authenticated;
GRANT ALL ON public.assignments TO service_role;
ALTER TABLE public.assignments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Enrolled students read assignments" ON public.assignments FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.enrollments e JOIN public.students s ON s.id = e.student_id
            WHERE e.course_id = assignments.course_id AND s.user_id = auth.uid())
    OR public.has_role(auth.uid(),'teacher') OR public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'super_admin')
  );
CREATE POLICY "Teachers manage assignments" ON public.assignments FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'teacher') OR public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'super_admin'))
  WITH CHECK (public.has_role(auth.uid(),'teacher') OR public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'super_admin'));

CREATE TABLE public.assignment_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid NOT NULL REFERENCES public.assignments(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  file_url text, content text,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  score numeric(6,2), feedback text,
  graded_by uuid REFERENCES auth.users(id), graded_at timestamptz,
  UNIQUE (assignment_id, student_id)
);
GRANT SELECT, INSERT, UPDATE ON public.assignment_submissions TO authenticated;
GRANT ALL ON public.assignment_submissions TO service_role;
ALTER TABLE public.assignment_submissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Students read own submissions" ON public.assignment_submissions FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.students s WHERE s.id = assignment_submissions.student_id AND s.user_id = auth.uid()));
CREATE POLICY "Students insert own submissions" ON public.assignment_submissions FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.students s WHERE s.id = assignment_submissions.student_id AND s.user_id = auth.uid()));
CREATE POLICY "Teachers read submissions" ON public.assignment_submissions FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'teacher') OR public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'super_admin'));
CREATE POLICY "Teachers grade submissions" ON public.assignment_submissions FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(),'teacher') OR public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'super_admin'))
  WITH CHECK (public.has_role(auth.uid(),'teacher') OR public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'super_admin'));

CREATE OR REPLACE VIEW public.content_visibility AS
SELECT s.user_id AS student_user_id, s.id AS student_id, e.course_id
FROM public.enrollments e JOIN public.students s ON s.id = e.student_id;
GRANT SELECT ON public.content_visibility TO authenticated;

CREATE TABLE public.question_bank (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  type question_type NOT NULL,
  difficulty question_difficulty NOT NULL DEFAULT 'medium',
  prompt text NOT NULL,
  choices jsonb, correct_answer jsonb,
  points numeric(5,2) NOT NULL DEFAULT 1,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.question_bank TO authenticated;
GRANT ALL ON public.question_bank TO service_role;
ALTER TABLE public.question_bank ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Teachers manage question bank" ON public.question_bank FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'teacher') OR public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'super_admin'))
  WITH CHECK (public.has_role(auth.uid(),'teacher') OR public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'super_admin'));

CREATE TABLE public.exams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  term_id uuid NOT NULL REFERENCES public.academic_terms(id) ON DELETE RESTRICT,
  title_ar text NOT NULL, title_en text,
  duration_minutes int NOT NULL DEFAULT 60,
  starts_at timestamptz, ends_at timestamptz,
  is_published boolean NOT NULL DEFAULT false,
  requires_mfa boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exams TO authenticated;
GRANT ALL ON public.exams TO service_role;
ALTER TABLE public.exams ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Enrolled students read published exams" ON public.exams FOR SELECT TO authenticated
  USING (
    (is_published AND EXISTS (SELECT 1 FROM public.enrollments e JOIN public.students s ON s.id = e.student_id
      WHERE e.course_id = exams.course_id AND s.user_id = auth.uid()))
    OR public.has_role(auth.uid(),'teacher') OR public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'super_admin')
  );
CREATE POLICY "Teachers manage exams" ON public.exams FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'teacher') OR public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'super_admin'))
  WITH CHECK (public.has_role(auth.uid(),'teacher') OR public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'super_admin'));

CREATE TABLE public.exam_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id uuid NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  started_at timestamptz NOT NULL DEFAULT now(),
  submitted_at timestamptz,
  mfa_verified boolean NOT NULL DEFAULT false,
  biometric_verified boolean NOT NULL DEFAULT false,
  answers jsonb, locked boolean NOT NULL DEFAULT false
);
GRANT SELECT, INSERT, UPDATE ON public.exam_attempts TO authenticated;
GRANT ALL ON public.exam_attempts TO service_role;
ALTER TABLE public.exam_attempts ENABLE ROW LEVEL SECURITY;
CREATE INDEX exam_attempts_student_idx ON public.exam_attempts(student_id);
CREATE POLICY "Students read own attempts" ON public.exam_attempts FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.students s WHERE s.id = exam_attempts.student_id AND s.user_id = auth.uid()));
CREATE POLICY "Students insert own attempts" ON public.exam_attempts FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.students s WHERE s.id = exam_attempts.student_id AND s.user_id = auth.uid()));
CREATE POLICY "Students update own unlocked attempts" ON public.exam_attempts FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.students s WHERE s.id = exam_attempts.student_id AND s.user_id = auth.uid()) AND locked = false);
CREATE POLICY "Teachers manage attempts" ON public.exam_attempts FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'teacher') OR public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'super_admin'))
  WITH CHECK (public.has_role(auth.uid(),'teacher') OR public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'super_admin'));

CREATE TABLE public.exam_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id uuid NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES public.question_bank(id) ON DELETE CASCADE,
  display_order int NOT NULL DEFAULT 0,
  UNIQUE (exam_id, question_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exam_questions TO authenticated;
GRANT ALL ON public.exam_questions TO service_role;
ALTER TABLE public.exam_questions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Teachers manage exam questions" ON public.exam_questions FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'teacher') OR public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'super_admin'))
  WITH CHECK (public.has_role(auth.uid(),'teacher') OR public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'super_admin'));
CREATE POLICY "Students read own attempt questions" ON public.exam_questions FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.exam_attempts a JOIN public.students s ON s.id = a.student_id
    WHERE a.exam_id = exam_questions.exam_id AND s.user_id = auth.uid()));

CREATE TABLE public.exam_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id uuid NOT NULL UNIQUE REFERENCES public.exam_attempts(id) ON DELETE CASCADE,
  score numeric(6,2) NOT NULL, max_score numeric(6,2) NOT NULL,
  graded_at timestamptz NOT NULL DEFAULT now(),
  graded_by uuid REFERENCES auth.users(id),
  finalized boolean NOT NULL DEFAULT false
);
GRANT SELECT, INSERT, UPDATE ON public.exam_results TO authenticated;
GRANT ALL ON public.exam_results TO service_role;
ALTER TABLE public.exam_results ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Students read own results" ON public.exam_results FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.exam_attempts a JOIN public.students s ON s.id = a.student_id
    WHERE a.id = exam_results.attempt_id AND s.user_id = auth.uid()));
CREATE POLICY "Teachers manage results" ON public.exam_results FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'teacher') OR public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'super_admin'))
  WITH CHECK (public.has_role(auth.uid(),'teacher') OR public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'super_admin'));

CREATE TABLE public.requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type request_type NOT NULL,
  status request_status NOT NULL DEFAULT 'open',
  current_stage text NOT NULL DEFAULT 'submitted',
  title text NOT NULL, description text, metadata jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.requests TO authenticated;
GRANT ALL ON public.requests TO service_role;
ALTER TABLE public.requests ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER requests_set_updated_at BEFORE UPDATE ON public.requests FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE POLICY "Users read own requests" ON public.requests FOR SELECT TO authenticated USING (auth.uid() = requester_id);
CREATE POLICY "Users create own requests" ON public.requests FOR INSERT TO authenticated WITH CHECK (auth.uid() = requester_id);
CREATE POLICY "Staff read all requests" ON public.requests FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'super_admin'));
CREATE POLICY "Staff update requests" ON public.requests FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'super_admin'))
  WITH CHECK (public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'super_admin'));

CREATE TABLE public.request_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES public.requests(id) ON DELETE CASCADE,
  stage text NOT NULL, actor_id uuid REFERENCES auth.users(id),
  action text NOT NULL, note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.request_history TO authenticated;
GRANT ALL ON public.request_history TO service_role;
ALTER TABLE public.request_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Requester reads own history" ON public.request_history FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.requests r WHERE r.id = request_history.request_id AND r.requester_id = auth.uid()));
CREATE POLICY "Staff manage history" ON public.request_history FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'super_admin'))
  WITH CHECK (public.has_role(auth.uid(),'staff') OR public.has_role(auth.uid(),'super_admin'));

CREATE TABLE public.email_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL UNIQUE,
  subject_ar text NOT NULL, subject_en text NOT NULL,
  body_ar text NOT NULL, body_en text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.email_templates TO authenticated;
GRANT ALL ON public.email_templates TO service_role;
ALTER TABLE public.email_templates ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER email_templates_set_updated_at BEFORE UPDATE ON public.email_templates FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE POLICY "Admins manage email templates" ON public.email_templates FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin')) WITH CHECK (public.has_role(auth.uid(),'super_admin'));

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  source_system notification_source NOT NULL DEFAULT 'system',
  title text NOT NULL, message text NOT NULL,
  link text, read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
CREATE INDEX notifications_user_idx ON public.notifications(user_id, read_at);
CREATE POLICY "Users read own notifications" ON public.notifications FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users mark own notifications" ON public.notifications FOR UPDATE TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TABLE public.cms_pages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title_ar text NOT NULL, title_en text NOT NULL,
  body_ar text, body_en text,
  is_published boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.cms_pages TO anon, authenticated;
GRANT ALL ON public.cms_pages TO service_role;
ALTER TABLE public.cms_pages ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER cms_pages_set_updated_at BEFORE UPDATE ON public.cms_pages FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE POLICY "Public read published pages" ON public.cms_pages FOR SELECT TO anon, authenticated USING (is_published);
CREATE POLICY "Admins manage pages" ON public.cms_pages FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin') OR public.has_role(auth.uid(),'staff'))
  WITH CHECK (public.has_role(auth.uid(),'super_admin') OR public.has_role(auth.uid(),'staff'));

CREATE TABLE public.knowledge_base (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topic text NOT NULL, content_ar text NOT NULL, content_en text NOT NULL,
  tags text[],
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.knowledge_base TO authenticated;
GRANT ALL ON public.knowledge_base TO service_role;
ALTER TABLE public.knowledge_base ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER knowledge_base_set_updated_at BEFORE UPDATE ON public.knowledge_base FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE POLICY "Authenticated read KB" ON public.knowledge_base FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage KB" ON public.knowledge_base FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin') OR public.has_role(auth.uid(),'staff'))
  WITH CHECK (public.has_role(auth.uid(),'super_admin') OR public.has_role(auth.uid(),'staff'));

CREATE TABLE public.audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES auth.users(id),
  action text NOT NULL, entity text NOT NULL, entity_id uuid,
  metadata jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.audit_log TO authenticated;
GRANT SELECT, INSERT ON public.audit_log TO service_role;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;
CREATE INDEX audit_log_created_idx ON public.audit_log(created_at DESC);
CREATE POLICY "Authenticated insert audit" ON public.audit_log FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = actor_id);
CREATE POLICY "Admins read audit" ON public.audit_log FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'super_admin'));

INSERT INTO public.roles_permissions (role, resource, action) VALUES
  ('super_admin','*','*'),
  ('staff','admissions','manage'),
  ('staff','students','manage'),
  ('staff','requests','manage'),
  ('teacher','courses','teach'),
  ('teacher','exams','manage'),
  ('teacher','assignments','manage'),
  ('student','courses','view'),
  ('student','assignments','submit'),
  ('student','exams','attempt'),
  ('trainer','courses','teach'),
  ('company','requests','create')
ON CONFLICT DO NOTHING;

INSERT INTO public.cms_pages (slug, title_ar, title_en, body_ar, body_en, is_published) VALUES
  ('home','جامعة باشن العالمية الأمريكية — سورية والخليج','Passion International University — Syria & Gulf',
   'مرحباً بكم في البوابة الرقمية لجامعة باشن العالمية الأمريكية.',
   'Welcome to the digital portal of Passion International University.', true),
  ('about','عن الجامعة','About the University','...','...', true);

INSERT INTO public.email_templates (key, subject_ar, subject_en, body_ar, body_en) VALUES
  ('admission_submitted','تم استلام طلب القبول','Admission request received',
   'مرحباً {{name}}، تم استلام طلب القبول الخاص بك.',
   'Hello {{name}}, your admission request has been received.'),
  ('admission_decision','قرار القبول','Admission decision',
   'مرحباً {{name}}، تم تحديث حالة طلبك إلى: {{status}}.',
   'Hello {{name}}, your admission status is now: {{status}}.');
