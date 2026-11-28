DROP POLICY "Students create own admission" ON public.admissions;
CREATE POLICY "Students create own admission" ON public.admissions FOR INSERT TO authenticated
WITH CHECK (
  EXISTS (SELECT 1 FROM public.students s WHERE s.id = admissions.student_id AND s.user_id = auth.uid())
  AND status::text IN ('submitted','draft')
  AND decision IS NULL AND decision_date IS NULL AND decision_reason IS NULL
  AND provisioned_user_id IS NULL
);

DROP POLICY "Teachers manage own office hour slots" ON public.office_hour_slots;
CREATE POLICY "Teachers manage own office hour slots" ON public.office_hour_slots FOR ALL TO authenticated
USING ((teacher_id = auth.uid()) OR private.is_account_admin(auth.uid()))
WITH CHECK (
  (teacher_id = auth.uid() AND EXISTS (
    SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid()
      AND r.role IN ('teacher','trainer','staff','registrar','admin','super_admin','department_head','dean')))
  OR private.is_account_admin(auth.uid())
);

REVOKE EXECUTE ON FUNCTION public.enrollment_passed(uuid) FROM authenticated;