-- app_metric_increments and job_leases are written only by background jobs running
-- with the service role. RLS was enabled with no policies, which is already
-- "deny everyone", but silence is indistinguishable from an oversight. Make the
-- intent explicit and withdraw the Data API grants.

REVOKE ALL ON public.app_metric_increments FROM anon, authenticated;
REVOKE ALL ON public.job_leases FROM anon, authenticated;
GRANT ALL ON public.app_metric_increments TO service_role;
GRANT ALL ON public.job_leases TO service_role;

ALTER TABLE public.app_metric_increments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_leases ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "No client access to metric increments" ON public.app_metric_increments;
CREATE POLICY "No client access to metric increments"
  ON public.app_metric_increments
  FOR ALL
  TO anon, authenticated
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS "No client access to job leases" ON public.job_leases;
CREATE POLICY "No client access to job leases"
  ON public.job_leases
  FOR ALL
  TO anon, authenticated
  USING (false)
  WITH CHECK (false);