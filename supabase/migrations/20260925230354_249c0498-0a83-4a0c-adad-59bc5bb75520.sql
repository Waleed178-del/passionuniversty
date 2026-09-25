REVOKE EXECUTE ON FUNCTION public.is_intake_reviewer(uuid) FROM authenticated;
DROP POLICY IF EXISTS "applicant docs staff read" ON storage.objects;
DROP POLICY IF EXISTS "applicant docs staff delete" ON storage.objects;
CREATE POLICY "applicant docs staff read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'applicant-docs' AND private.is_intake_reviewer(auth.uid()));
CREATE POLICY "applicant docs staff delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'applicant-docs' AND private.is_intake_reviewer(auth.uid()));