REVOKE ALL ON FUNCTION public.assert_request_transition() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.touch_support_ticket() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.assert_request_transition() TO service_role;
GRANT EXECUTE ON FUNCTION public.touch_support_ticket() TO service_role;
