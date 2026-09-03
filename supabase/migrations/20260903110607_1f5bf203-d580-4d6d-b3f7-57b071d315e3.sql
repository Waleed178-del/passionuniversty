-- Phase 5: trainer is a permission alias to teacher. Any policy that tested
-- 'teacher' by equality silently denied trainers; route them all through one helper.
CREATE OR REPLACE FUNCTION private.is_teaching_staff(_uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = _uid
      AND ur.role IN ('teacher'::public.app_role, 'trainer'::public.app_role)
  )
$$;

REVOKE ALL ON FUNCTION private.is_teaching_staff(uuid) FROM PUBLIC;

DROP POLICY IF EXISTS "Scoped read courses" ON public.courses;
CREATE POLICY "Scoped read courses" ON public.courses
FOR SELECT TO authenticated
USING (
  private.has_role(auth.uid(), 'super_admin'::public.app_role)
  OR private.has_role(auth.uid(), 'staff'::public.app_role)
  OR private.is_teaching_staff(auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.students s
    WHERE s.user_id = auth.uid() AND s.program_id = courses.program_id
  )
  OR EXISTS (
    SELECT 1 FROM public.enrollments e
    JOIN public.students s ON s.id = e.student_id
    WHERE s.user_id = auth.uid() AND e.course_id = courses.id
  )
);

DROP POLICY IF EXISTS "Authenticated read scoped media assets" ON public.media_assets;
CREATE POLICY "Authenticated read scoped media assets" ON public.media_assets
FOR SELECT TO authenticated
USING (
  bucket_path LIKE 'cms/%'
  OR uploaded_by = auth.uid()
  OR private.has_role(auth.uid(), 'super_admin'::public.app_role)
  OR private.has_role(auth.uid(), 'staff'::public.app_role)
  OR private.has_role(auth.uid(), 'student_affairs'::public.app_role)
  OR private.is_teaching_staff(auth.uid())
);

DROP POLICY IF EXISTS "Staff read all terms" ON public.academic_terms;
CREATE POLICY "Staff read all terms" ON public.academic_terms
FOR SELECT TO authenticated
USING (
  private.has_role(auth.uid(), 'staff'::public.app_role)
  OR private.has_role(auth.uid(), 'super_admin'::public.app_role)
  OR private.is_teaching_staff(auth.uid())
);

DROP POLICY IF EXISTS "Staff read KB" ON public.knowledge_base;
CREATE POLICY "Staff read KB" ON public.knowledge_base
FOR SELECT TO authenticated
USING (
  private.has_role(auth.uid(), 'staff'::public.app_role)
  OR private.has_role(auth.uid(), 'super_admin'::public.app_role)
  OR private.is_teaching_staff(auth.uid())
);

DROP POLICY IF EXISTS "Submission read for owner and graders" ON storage.objects;
CREATE POLICY "Submission read for owner and graders" ON storage.objects
FOR SELECT TO authenticated
USING (
  bucket_id = 'submissions'
  AND (
    (storage.foldername(name))[1] = auth.uid()::text
    OR private.is_teaching_staff(auth.uid())
    OR private.has_role(auth.uid(), 'staff'::public.app_role)
    OR private.has_role(auth.uid(), 'super_admin'::public.app_role)
  )
);

DROP POLICY IF EXISTS "request_transitions staff read" ON public.request_transitions;
CREATE POLICY "request_transitions staff read" ON public.request_transitions
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.role = ANY (ARRAY[
        'staff'::public.app_role, 'super_admin'::public.app_role, 'registrar'::public.app_role,
        'dean'::public.app_role, 'department_head'::public.app_role, 'student_affairs'::public.app_role,
        'exam_board'::public.app_role, 'finance_staff'::public.app_role,
        'teacher'::public.app_role, 'trainer'::public.app_role
      ])
  )
);

DROP POLICY IF EXISTS "Staff can view stage definitions" ON public.request_stage_definitions;
CREATE POLICY "Staff can view stage definitions" ON public.request_stage_definitions
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.role = ANY (ARRAY[
        'staff'::public.app_role, 'super_admin'::public.app_role, 'registrar'::public.app_role,
        'dean'::public.app_role, 'department_head'::public.app_role, 'student_affairs'::public.app_role,
        'exam_board'::public.app_role, 'finance_staff'::public.app_role,
        'teacher'::public.app_role, 'trainer'::public.app_role
      ])
  )
);