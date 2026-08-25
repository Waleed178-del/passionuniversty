-- rate_limit_events and kb_chunks are internal tables written only by the
-- service role. RLS with no policy already denies anon/authenticated access;
-- add explicit service_role policies so the posture is documented and the
-- linter warning clears.
CREATE POLICY "service role manages rate limit events" ON public.rate_limit_events
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "service role manages kb chunks" ON public.kb_chunks
  FOR ALL TO service_role USING (true) WITH CHECK (true);