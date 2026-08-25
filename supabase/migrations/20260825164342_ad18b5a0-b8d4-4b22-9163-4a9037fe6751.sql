-- 1) email_outbox: writes are a backend-only concern.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.email_outbox FROM authenticated, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.email_outbox TO service_role;

-- 2) Academic metadata: require an approved account, not just any role row.
DROP POLICY IF EXISTS "prerequisite_groups readable by provisioned users" ON public.prerequisite_groups;
CREATE POLICY "prerequisite_groups readable by approved users" ON public.prerequisite_groups
  FOR SELECT TO authenticated
  USING (private.is_approved(auth.uid()));

DROP POLICY IF EXISTS "prerequisite_group_items readable by provisioned users" ON public.prerequisite_group_items;
CREATE POLICY "prerequisite_group_items readable by approved users" ON public.prerequisite_group_items
  FOR SELECT TO authenticated
  USING (private.is_approved(auth.uid()));

DROP POLICY IF EXISTS "program_requirements readable by provisioned users" ON public.program_requirements;
CREATE POLICY "program_requirements readable by approved users" ON public.program_requirements
  FOR SELECT TO authenticated
  USING (private.is_approved(auth.uid()));

DROP POLICY IF EXISTS "rooms readable by provisioned users" ON public.rooms;
CREATE POLICY "rooms readable by approved users" ON public.rooms
  FOR SELECT TO authenticated
  USING (private.is_approved(auth.uid()));

DROP POLICY IF EXISTS "buildings readable by provisioned users" ON public.buildings;
CREATE POLICY "buildings readable by approved users" ON public.buildings
  FOR SELECT TO authenticated
  USING (private.is_approved(auth.uid()));

DROP POLICY IF EXISTS "room_schedules readable by provisioned users" ON public.room_schedules;
CREATE POLICY "room_schedules readable by approved users" ON public.room_schedules
  FOR SELECT TO authenticated
  USING (private.is_approved(auth.uid()));