CREATE TABLE public.app_releases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version text NOT NULL,
  notes text,
  file_path text NOT NULL,
  file_size bigint NOT NULL DEFAULT 0,
  uploaded_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.app_releases TO authenticated;
GRANT ALL ON public.app_releases TO service_role;
ALTER TABLE public.app_releases ENABLE ROW LEVEL SECURITY;
CREATE POLICY "signed-in read app releases" ON public.app_releases FOR SELECT TO authenticated USING (true);
CREATE POLICY "admins manage app releases" ON public.app_releases FOR ALL TO authenticated
  USING (private.is_account_admin(auth.uid()))
  WITH CHECK (private.is_account_admin(auth.uid()));

CREATE POLICY "signed-in read apk" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'app-releases');
CREATE POLICY "admins write apk" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'app-releases' AND private.is_account_admin(auth.uid()));
CREATE POLICY "admins update apk" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'app-releases' AND private.is_account_admin(auth.uid()));
CREATE POLICY "admins delete apk" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'app-releases' AND private.is_account_admin(auth.uid()));