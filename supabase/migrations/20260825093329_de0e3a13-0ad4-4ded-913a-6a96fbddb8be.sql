GRANT EXECUTE ON FUNCTION private.is_intake_reviewer(uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "reviewers read all applications" ON public.instructor_applications;
CREATE POLICY "reviewers read all applications"
  ON public.instructor_applications FOR SELECT TO authenticated
  USING (private.is_intake_reviewer(auth.uid()));

DROP POLICY IF EXISTS "reviewers decide applications" ON public.instructor_applications;
CREATE POLICY "reviewers decide applications"
  ON public.instructor_applications FOR UPDATE TO authenticated
  USING (private.is_intake_reviewer(auth.uid()))
  WITH CHECK (private.is_intake_reviewer(auth.uid()));

DROP POLICY IF EXISTS "reviewers read all application files" ON public.instructor_application_files;
CREATE POLICY "reviewers read all application files"
  ON public.instructor_application_files FOR SELECT TO authenticated
  USING (private.is_intake_reviewer(auth.uid()));

REVOKE EXECUTE ON FUNCTION public.is_intake_reviewer(uuid) FROM PUBLIC, anon, authenticated;