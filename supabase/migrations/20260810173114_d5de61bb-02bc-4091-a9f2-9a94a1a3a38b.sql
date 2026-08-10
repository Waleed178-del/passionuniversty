CREATE OR REPLACE FUNCTION private.is_intake_reviewer(_uid uuid)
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

DROP POLICY "reviewers read all applications" ON public.instructor_applications;
DROP POLICY "reviewers decide applications" ON public.instructor_applications;
DROP POLICY "reviewers read all application files" ON public.instructor_application_files;

CREATE POLICY "reviewers read all applications" ON public.instructor_applications
  FOR SELECT TO authenticated USING (private.is_intake_reviewer(auth.uid()));
CREATE POLICY "reviewers decide applications" ON public.instructor_applications
  FOR UPDATE TO authenticated
  USING (private.is_intake_reviewer(auth.uid()))
  WITH CHECK (private.is_intake_reviewer(auth.uid()));
CREATE POLICY "reviewers read all application files" ON public.instructor_application_files
  FOR SELECT TO authenticated USING (private.is_intake_reviewer(auth.uid()));

DROP FUNCTION public.is_intake_reviewer(uuid);