-- Academic terms: scope non-staff reads to active terms only
DROP POLICY IF EXISTS "Authenticated read terms" ON public.academic_terms;

CREATE POLICY "Staff read all terms" ON public.academic_terms
  FOR SELECT TO authenticated
  USING (
    private.has_role(auth.uid(), 'staff'::public.app_role)
    OR private.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR private.has_role(auth.uid(), 'teacher'::public.app_role)
  );

CREATE POLICY "Users read active terms" ON public.academic_terms
  FOR SELECT TO authenticated
  USING (is_active = true);

-- Knowledge base: restrict direct reads to staff/admin/teacher; AI assistant reads server-side
DROP POLICY IF EXISTS "Authenticated read KB" ON public.knowledge_base;

CREATE POLICY "Staff read KB" ON public.knowledge_base
  FOR SELECT TO authenticated
  USING (
    private.has_role(auth.uid(), 'staff'::public.app_role)
    OR private.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR private.has_role(auth.uid(), 'teacher'::public.app_role)
  );