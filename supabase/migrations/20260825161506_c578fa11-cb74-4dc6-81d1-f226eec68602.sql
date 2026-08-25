-- 1) Make is_registrar check the actual registrar role instead of generic staff
CREATE OR REPLACE FUNCTION private.is_registrar(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  select private.has_role(_user_id, 'registrar'::app_role)
      or private.has_role(_user_id, 'admin'::app_role)
      or private.has_role(_user_id, 'super_admin'::app_role);
$$;

-- 2) Replace is_finance_staff with is_registrar in all "managed by registrar" write policies

DROP POLICY IF EXISTS "buildings managed by registrar" ON public.buildings;
CREATE POLICY "buildings managed by registrar" ON public.buildings
  FOR ALL TO authenticated
  USING (private.is_registrar(auth.uid()))
  WITH CHECK (private.is_registrar(auth.uid()));

DROP POLICY IF EXISTS "rooms managed by registrar" ON public.rooms;
CREATE POLICY "rooms managed by registrar" ON public.rooms
  FOR ALL TO authenticated
  USING (private.is_registrar(auth.uid()))
  WITH CHECK (private.is_registrar(auth.uid()));

DROP POLICY IF EXISTS "room_schedules managed by registrar" ON public.room_schedules;
CREATE POLICY "room_schedules managed by registrar" ON public.room_schedules
  FOR ALL TO authenticated
  USING (private.is_registrar(auth.uid()))
  WITH CHECK (private.is_registrar(auth.uid()));

DROP POLICY IF EXISTS "prerequisite_groups managed by registrar" ON public.prerequisite_groups;
CREATE POLICY "prerequisite_groups managed by registrar" ON public.prerequisite_groups
  FOR ALL TO authenticated
  USING (private.is_registrar(auth.uid()))
  WITH CHECK (private.is_registrar(auth.uid()));

DROP POLICY IF EXISTS "prerequisite_group_items managed by registrar" ON public.prerequisite_group_items;
CREATE POLICY "prerequisite_group_items managed by registrar" ON public.prerequisite_group_items
  FOR ALL TO authenticated
  USING (private.is_registrar(auth.uid()))
  WITH CHECK (private.is_registrar(auth.uid()));

DROP POLICY IF EXISTS "program_requirements managed by registrar" ON public.program_requirements;
CREATE POLICY "program_requirements managed by registrar" ON public.program_requirements
  FOR ALL TO authenticated
  USING (private.is_registrar(auth.uid()))
  WITH CHECK (private.is_registrar(auth.uid()));

DROP POLICY IF EXISTS "course_offerings managed by registrar" ON public.course_offerings;
CREATE POLICY "course_offerings managed by registrar" ON public.course_offerings
  FOR ALL TO authenticated
  USING (private.is_registrar(auth.uid()))
  WITH CHECK (private.is_registrar(auth.uid()));

DROP POLICY IF EXISTS "instructor_assignments managed by registrar" ON public.instructor_assignments;
CREATE POLICY "instructor_assignments managed by registrar" ON public.instructor_assignments
  FOR ALL TO authenticated
  USING (private.is_registrar(auth.uid()))
  WITH CHECK (private.is_registrar(auth.uid()));

DROP POLICY IF EXISTS "study_plans managed by registrar" ON public.study_plans;
CREATE POLICY "study_plans managed by registrar" ON public.study_plans
  FOR ALL TO authenticated
  USING (private.is_registrar(auth.uid()))
  WITH CHECK (private.is_registrar(auth.uid()));

DROP POLICY IF EXISTS "study_plan_courses managed by registrar" ON public.study_plan_courses;
CREATE POLICY "study_plan_courses managed by registrar" ON public.study_plan_courses
  FOR ALL TO authenticated
  USING (private.is_registrar(auth.uid()))
  WITH CHECK (private.is_registrar(auth.uid()));

DROP POLICY IF EXISTS "class_sessions managed by staff and instructors" ON public.class_sessions;
CREATE POLICY "class_sessions managed by staff and instructors" ON public.class_sessions
  FOR ALL TO authenticated
  USING (private.is_registrar(auth.uid()) OR private.is_instructor_of_course(auth.uid(), course_id))
  WITH CHECK (private.is_registrar(auth.uid()) OR private.is_instructor_of_course(auth.uid(), course_id));

DROP POLICY IF EXISTS "attendance_records managed by staff and instructors" ON public.attendance_records;
CREATE POLICY "attendance_records managed by staff and instructors" ON public.attendance_records
  FOR ALL TO authenticated
  USING (private.is_registrar(auth.uid()) OR EXISTS (
    SELECT 1 FROM class_sessions cs
    WHERE cs.id = attendance_records.session_id
      AND private.is_instructor_of_course(auth.uid(), cs.course_id)))
  WITH CHECK (private.is_registrar(auth.uid()) OR EXISTS (
    SELECT 1 FROM class_sessions cs
    WHERE cs.id = attendance_records.session_id
      AND private.is_instructor_of_course(auth.uid(), cs.course_id)));

DROP POLICY IF EXISTS "attendance_summary managed by registrar" ON public.course_attendance_summary;
CREATE POLICY "attendance_summary managed by registrar" ON public.course_attendance_summary
  FOR ALL TO authenticated
  USING (private.is_registrar(auth.uid()))
  WITH CHECK (private.is_registrar(auth.uid()));