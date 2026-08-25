DROP POLICY IF EXISTS "Graders manage grade categories" ON public.course_grade_categories;
CREATE POLICY "Graders manage grade categories" ON public.course_grade_categories
FOR ALL TO authenticated
USING (private.can_grade_course(auth.uid(), course_id))
WITH CHECK (private.can_grade_course(auth.uid(), course_id));

DROP POLICY IF EXISTS "Teachers manage exam questions" ON public.exam_questions;
CREATE POLICY "Teachers manage exam questions" ON public.exam_questions
FOR ALL TO authenticated
USING (
  private.has_role(auth.uid(), 'staff'::public.app_role)
  OR private.has_role(auth.uid(), 'super_admin'::public.app_role)
  OR EXISTS (
    SELECT 1 FROM public.exams e
    WHERE e.id = exam_questions.exam_id
      AND private.is_instructor_of_course(auth.uid(), e.course_id)
  )
)
WITH CHECK (
  private.has_role(auth.uid(), 'staff'::public.app_role)
  OR private.has_role(auth.uid(), 'super_admin'::public.app_role)
  OR EXISTS (
    SELECT 1 FROM public.exams e
    WHERE e.id = exam_questions.exam_id
      AND private.is_instructor_of_course(auth.uid(), e.course_id)
  )
);