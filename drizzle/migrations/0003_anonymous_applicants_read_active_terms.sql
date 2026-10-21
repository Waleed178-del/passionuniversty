GRANT SELECT ON TABLE public.academic_terms TO anon;
CREATE POLICY "Anonymous applicants read active terms"
ON public.academic_terms FOR SELECT TO anon
USING (is_active = true);