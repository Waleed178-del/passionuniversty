-- 1) academic_terms: explicit staff/admin-only create & delete policies (replacing reliance on the broad ALL policy)
DROP POLICY IF EXISTS "Admins manage terms" ON public.academic_terms;

CREATE POLICY "Staff insert terms" ON public.academic_terms
  FOR INSERT TO authenticated
  WITH CHECK (private.has_role(auth.uid(), 'super_admin'::app_role) OR private.has_role(auth.uid(), 'staff'::app_role));

CREATE POLICY "Staff update terms" ON public.academic_terms
  FOR UPDATE TO authenticated
  USING (private.has_role(auth.uid(), 'super_admin'::app_role) OR private.has_role(auth.uid(), 'staff'::app_role))
  WITH CHECK (private.has_role(auth.uid(), 'super_admin'::app_role) OR private.has_role(auth.uid(), 'staff'::app_role));

CREATE POLICY "Staff delete terms" ON public.academic_terms
  FOR DELETE TO authenticated
  USING (private.has_role(auth.uid(), 'super_admin'::app_role) OR private.has_role(auth.uid(), 'staff'::app_role));

-- 2) avatars bucket: restrict reads to the owning user (files live under <user_id>/...) plus staff/admins
DROP POLICY IF EXISTS "Signed-in users read avatars" ON storage.objects;

CREATE POLICY "Owner reads own avatar" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR owner = auth.uid()
      OR private.has_role(auth.uid(), 'staff'::app_role)
      OR private.has_role(auth.uid(), 'super_admin'::app_role)
    )
  );