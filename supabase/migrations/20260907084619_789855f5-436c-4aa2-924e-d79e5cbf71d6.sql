DROP POLICY IF EXISTS "Officers and awarded students read programmes" ON public.scholarship_programmes;
CREATE POLICY "Officers and awarded students read programmes"
ON public.scholarship_programmes FOR SELECT TO authenticated
USING (
  private.is_registry_officer(auth.uid())
  OR private.is_finance_staff(auth.uid())
  OR private.has_role(auth.uid(), 'admin')
  OR EXISTS (
    SELECT 1
    FROM public.scholarship_awards a
    JOIN public.students s ON s.id = a.student_id
    WHERE a.programme_id = scholarship_programmes.id AND s.user_id = auth.uid()
  )
);