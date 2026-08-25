
REVOKE EXECUTE ON FUNCTION public.protect_founder_roles() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.is_founder(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_founder(uuid) TO service_role;
