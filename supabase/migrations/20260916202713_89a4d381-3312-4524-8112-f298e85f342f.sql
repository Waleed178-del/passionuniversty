-- Public catalogue tables were granted full write privileges to `anon`.
-- Writes were blocked only by RLS; narrow the grants to match the policies.
REVOKE ALL ON public.programs FROM anon;
REVOKE ALL ON public.faculties FROM anon;
GRANT SELECT ON public.programs TO anon;
GRANT SELECT ON public.faculties TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.programs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.faculties TO authenticated;
GRANT ALL ON public.programs TO service_role;
GRANT ALL ON public.faculties TO service_role;