
CREATE POLICY "Students insert own record" ON public.students
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND admission_status = 'submitted');

CREATE POLICY "Students update own pending record" ON public.students
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id AND admission_status IN ('submitted','under_review'))
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Students create own admission" ON public.admissions
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.students s WHERE s.id = admissions.student_id AND s.user_id = auth.uid()));
