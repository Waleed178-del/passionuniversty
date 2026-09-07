-- Competency registers: curators and schedule officers only
DROP POLICY IF EXISTS "Signed-in users read course competencies" ON public.course_competencies;
CREATE POLICY "Curators and schedulers read course competencies"
ON public.course_competencies FOR SELECT TO authenticated
USING (private.is_competency_curator(auth.uid()) OR private.is_schedule_officer(auth.uid()));

DROP POLICY IF EXISTS "Signed-in users read instructor competencies" ON public.instructor_competencies;
CREATE POLICY "Curators and schedulers read instructor competencies"
ON public.instructor_competencies FOR SELECT TO authenticated
USING (
  private.is_competency_curator(auth.uid())
  OR private.is_schedule_officer(auth.uid())
  OR user_id = auth.uid()
);

-- Library copies: library staff, or the borrower of that copy
DROP POLICY IF EXISTS "Everyone signed in reads copies" ON public.library_copies;
CREATE POLICY "Library staff and borrowers read copies"
ON public.library_copies FOR SELECT TO authenticated
USING (
  private.is_library_staff(auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.library_loans l
    WHERE l.copy_id = library_copies.id AND l.borrower_id = auth.uid()
  )
);

-- Scholarship programmes: registry/finance, or a student holding an award on it
DROP POLICY IF EXISTS "Signed-in users read programmes" ON public.scholarship_programmes;
CREATE POLICY "Officers and awarded students read programmes"
ON public.scholarship_programmes FOR SELECT TO authenticated
USING (
  private.is_registry_officer(auth.uid())
  OR private.is_finance_staff(auth.uid())
  OR EXISTS (
    SELECT 1
    FROM public.scholarship_awards a
    JOIN public.students s ON s.id = a.student_id
    WHERE a.programme_id = scholarship_programmes.id AND s.user_id = auth.uid()
  )
);