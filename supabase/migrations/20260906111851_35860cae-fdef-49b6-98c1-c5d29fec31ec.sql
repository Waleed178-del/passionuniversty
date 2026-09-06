REVOKE ALL ON FUNCTION public.substitute_candidates(uuid) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.substitute_candidates(uuid) TO service_role;