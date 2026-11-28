DROP POLICY IF EXISTS "signed-in read apk" ON storage.objects;
CREATE POLICY "admins read apk" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'app-releases' AND private.is_account_admin((select auth.uid())));