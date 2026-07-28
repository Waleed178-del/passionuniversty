-- 1) Move SECURITY DEFINER helpers out of the API-exposed public schema
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM anon;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

ALTER FUNCTION public.has_role(uuid, public.app_role) SET SCHEMA private;
ALTER FUNCTION public.is_conversation_participant(uuid, uuid) SET SCHEMA private;

ALTER FUNCTION private.has_role(uuid, public.app_role) SET search_path = public, private;
ALTER FUNCTION private.is_conversation_participant(uuid, uuid) SET search_path = public, private;

REVOKE ALL ON FUNCTION private.has_role(uuid, public.app_role) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.is_conversation_participant(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.has_role(uuid, public.app_role) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_conversation_participant(uuid, uuid) TO authenticated, service_role;

-- 2) audit_log: no client-side inserts, service role only
DROP POLICY IF EXISTS "Authenticated insert audit" ON public.audit_log;
REVOKE INSERT, UPDATE, DELETE ON public.audit_log FROM authenticated;
GRANT ALL ON public.audit_log TO service_role;

DROP POLICY IF EXISTS "Admins read audit" ON public.audit_log;
CREATE POLICY "Admins read audit" ON public.audit_log
  FOR SELECT TO authenticated
  USING (private.has_role(auth.uid(), 'super_admin'::public.app_role));

-- 3) roles_permissions: admin-only visibility
DROP POLICY IF EXISTS "Authenticated read permissions" ON public.roles_permissions;
DROP POLICY IF EXISTS "Admins manage permissions" ON public.roles_permissions;
CREATE POLICY "Admins manage permissions" ON public.roles_permissions
  FOR ALL TO authenticated
  USING (private.has_role(auth.uid(), 'super_admin'::public.app_role))
  WITH CHECK (private.has_role(auth.uid(), 'super_admin'::public.app_role));

-- 4) courses: scope student reads
DROP POLICY IF EXISTS "Authenticated read courses" ON public.courses;
DROP POLICY IF EXISTS "Admins manage courses" ON public.courses;
CREATE POLICY "Admins manage courses" ON public.courses
  FOR ALL TO authenticated
  USING (private.has_role(auth.uid(), 'super_admin'::public.app_role) OR private.has_role(auth.uid(), 'staff'::public.app_role))
  WITH CHECK (private.has_role(auth.uid(), 'super_admin'::public.app_role) OR private.has_role(auth.uid(), 'staff'::public.app_role));

CREATE POLICY "Scoped read courses" ON public.courses
  FOR SELECT TO authenticated
  USING (
    private.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR private.has_role(auth.uid(), 'staff'::public.app_role)
    OR private.has_role(auth.uid(), 'teacher'::public.app_role)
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

-- 5) course_instructors: scope reads
DROP POLICY IF EXISTS "Authenticated read instructors" ON public.course_instructors;
DROP POLICY IF EXISTS "Staff manage instructors" ON public.course_instructors;
CREATE POLICY "Staff manage instructors" ON public.course_instructors
  FOR ALL TO authenticated
  USING (private.has_role(auth.uid(), 'staff'::public.app_role) OR private.has_role(auth.uid(), 'super_admin'::public.app_role))
  WITH CHECK (private.has_role(auth.uid(), 'staff'::public.app_role) OR private.has_role(auth.uid(), 'super_admin'::public.app_role));

CREATE POLICY "Scoped read instructors" ON public.course_instructors
  FOR SELECT TO authenticated
  USING (
    private.has_role(auth.uid(), 'staff'::public.app_role)
    OR private.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR teacher_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.enrollments e
      JOIN public.students s ON s.id = e.student_id
      WHERE s.user_id = auth.uid() AND e.course_id = course_instructors.course_id
    )
  );