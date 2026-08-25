-- The reapply action moves to a trusted server function (service role), so the
-- publicly reachable SECURITY DEFINER entry point is no longer needed.
DROP FUNCTION IF EXISTS public.request_account_review(text);