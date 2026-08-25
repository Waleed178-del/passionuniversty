-- 1. Workflow transitions: staff-only read (no client code reads this table;
--    all workflow writes already go through the service role)
DROP POLICY "request_transitions_read" ON public.request_transitions;
CREATE POLICY "request_transitions staff read" ON public.request_transitions
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.role IN ('staff','super_admin','registrar','dean','department_head','student_affairs','exam_board','finance_staff','teacher')
  ));

-- 2. Stage definitions: staff-only read. The requests page gets sanitized
--    stage labels via a service-role server function for non-staff users.
DROP POLICY "Authenticated users can view stage definitions" ON public.request_stage_definitions;
CREATE POLICY "Staff can view stage definitions" ON public.request_stage_definitions
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.role IN ('staff','super_admin','registrar','dean','department_head','student_affairs','exam_board','finance_staff','teacher')
  ));

-- 3. Facility & curriculum reference data: provisioned accounts only
--    (must hold at least one assigned role). Students/staff unaffected.
DROP POLICY "buildings readable by signed in users" ON public.buildings;
CREATE POLICY "buildings readable by provisioned users" ON public.buildings
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid()));

DROP POLICY "rooms readable by signed in users" ON public.rooms;
CREATE POLICY "rooms readable by provisioned users" ON public.rooms
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid()));

DROP POLICY "room_schedules readable by signed in users" ON public.room_schedules;
CREATE POLICY "room_schedules readable by provisioned users" ON public.room_schedules
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid()));

DROP POLICY "program_requirements readable by signed in users" ON public.program_requirements;
CREATE POLICY "program_requirements readable by provisioned users" ON public.program_requirements
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid()));

DROP POLICY "prerequisite_groups readable by signed in users" ON public.prerequisite_groups;
CREATE POLICY "prerequisite_groups readable by provisioned users" ON public.prerequisite_groups
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid()));

DROP POLICY "prerequisite_group_items readable by signed in users" ON public.prerequisite_group_items;
CREATE POLICY "prerequisite_group_items readable by provisioned users" ON public.prerequisite_group_items
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid()));