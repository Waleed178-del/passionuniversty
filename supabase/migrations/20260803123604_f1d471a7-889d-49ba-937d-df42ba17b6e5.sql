CREATE POLICY "Students upload own submissions" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'submissions' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Students update own submissions" ON storage.objects
FOR UPDATE TO authenticated
USING (bucket_id = 'submissions' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Submission read for owner and graders" ON storage.objects
FOR SELECT TO authenticated
USING (
  bucket_id = 'submissions'
  AND (
    (storage.foldername(name))[1] = auth.uid()::text
    OR private.has_role(auth.uid(), 'teacher'::app_role)
    OR private.has_role(auth.uid(), 'staff'::app_role)
    OR private.has_role(auth.uid(), 'super_admin'::app_role)
  )
);

CREATE POLICY "Submission delete for owner and admins" ON storage.objects
FOR DELETE TO authenticated
USING (
  bucket_id = 'submissions'
  AND (
    (storage.foldername(name))[1] = auth.uid()::text
    OR private.has_role(auth.uid(), 'super_admin'::app_role)
  )
);
