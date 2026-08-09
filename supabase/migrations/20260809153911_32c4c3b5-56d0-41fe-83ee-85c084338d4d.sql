-- Provisioned-member check: any user with at least one assigned role.
CREATE OR REPLACE FUNCTION private.is_member(_uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT _uid IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _uid);
$$;

REVOKE ALL ON FUNCTION private.is_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_member(uuid) TO authenticated, service_role;

-- 1) academic_terms: shared reference data, but only for provisioned members.
DROP POLICY IF EXISTS "Users read active terms" ON public.academic_terms;
CREATE POLICY "Members read active terms"
  ON public.academic_terms FOR SELECT TO authenticated
  USING (is_active = true AND private.is_member(auth.uid()));

-- 2) course_offerings: no anonymous access to capacity/enrolment/pricing.
DROP POLICY IF EXISTS "course_offerings readable when not draft" ON public.course_offerings;
CREATE POLICY "course_offerings readable when not draft"
  ON public.course_offerings FOR SELECT TO authenticated
  USING (
    private.is_finance_staff(auth.uid())
    OR private.is_instructor_of_course(auth.uid(), course_id)
    OR (enrollment_status <> 'draft'::public.offering_enrollment_status
        AND private.is_member(auth.uid()))
  );
REVOKE SELECT ON public.course_offerings FROM anon;

-- 3) fee_schedules: staff, or a student's own programme fees only.
DROP POLICY IF EXISTS "fee_schedules readable by authenticated" ON public.fee_schedules;
CREATE POLICY "fee_schedules readable by staff or own program"
  ON public.fee_schedules FOR SELECT TO authenticated
  USING (
    private.is_finance_staff(auth.uid())
    OR private.is_registry_officer(auth.uid())
    OR private.has_role(auth.uid(), 'staff')
    OR (
      is_active = true
      AND EXISTS (
        SELECT 1 FROM public.students s
        WHERE s.user_id = auth.uid()
          AND (fee_schedules.program_id IS NULL OR fee_schedules.program_id = s.program_id)
      )
    )
  );