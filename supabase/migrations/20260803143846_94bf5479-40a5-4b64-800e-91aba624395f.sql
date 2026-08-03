REVOKE ALL ON FUNCTION public.protect_profile_mfa_flag() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.protect_profile_mfa_flag() FROM anon;
REVOKE ALL ON FUNCTION public.protect_profile_mfa_flag() FROM authenticated;

COMMENT ON TABLE public.rate_limit_events IS
  'Throttling ledger. Intentionally has no RLS policies: only the service role (server functions) reads or writes it.';