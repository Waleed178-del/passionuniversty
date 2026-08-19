REVOKE ALL ON FUNCTION public.protect_preference_outcome_fields() FROM authenticated, anon, PUBLIC;
REVOKE ALL ON FUNCTION public.assert_preference_submission_transition() FROM authenticated, anon, PUBLIC;
REVOKE ALL ON FUNCTION public.assert_preference_count_on_submit() FROM authenticated, anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.protect_preference_outcome_fields() TO service_role;
GRANT EXECUTE ON FUNCTION public.assert_preference_submission_transition() TO service_role;
GRANT EXECUTE ON FUNCTION public.assert_preference_count_on_submit() TO service_role;