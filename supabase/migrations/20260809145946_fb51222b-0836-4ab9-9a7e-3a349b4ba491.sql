-- 1) media_assets: restrict metadata exposure
DROP POLICY IF EXISTS "Anyone can read media assets" ON public.media_assets;

CREATE POLICY "Anon reads cms media assets"
ON public.media_assets FOR SELECT TO anon
USING (bucket_path LIKE 'cms/%');

CREATE POLICY "Authenticated read scoped media assets"
ON public.media_assets FOR SELECT TO authenticated
USING (
  bucket_path LIKE 'cms/%'
  OR uploaded_by = auth.uid()
  OR private.has_role(auth.uid(), 'super_admin')
  OR private.has_role(auth.uid(), 'staff')
  OR private.has_role(auth.uid(), 'student_affairs')
  OR private.has_role(auth.uid(), 'teacher')
);

-- 2) SECURITY DEFINER functions: remove API-callable EXECUTE where not needed
REVOKE ALL ON FUNCTION public.claim_print_job() FROM anon, authenticated;
REVOKE ALL ON FUNCTION public.settle_payment_attempt(text, text, text, jsonb, text) FROM anon, authenticated;
REVOKE ALL ON FUNCTION public.is_registry_officer(uuid) FROM anon;
REVOKE ALL ON FUNCTION public.is_support_agent(uuid) FROM anon;
REVOKE ALL ON FUNCTION public.decide_profile_change(uuid, boolean, text) FROM anon;
