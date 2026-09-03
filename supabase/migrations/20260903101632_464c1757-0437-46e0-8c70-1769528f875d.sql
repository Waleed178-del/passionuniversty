CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Shared secret for the ops cron endpoint. Kept in the `private` schema with no
-- grants: only the service role / definer routines can read it, and it can be
-- rotated without a code change.
CREATE TABLE IF NOT EXISTS private.ops_secrets (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON private.ops_secrets FROM PUBLIC;

CREATE OR REPLACE FUNCTION private.run_ops_tick(_tick text)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = private, extensions, public
AS $$
DECLARE
  _base text;
  _secret text;
  _request_id bigint;
BEGIN
  SELECT value INTO _base FROM private.ops_secrets WHERE key = 'ops_cron_base_url';
  SELECT value INTO _secret FROM private.ops_secrets WHERE key = 'ops_cron_secret';
  -- Missing configuration must not raise: a failing cron job would otherwise
  -- retry noisily forever. The endpoint is simply not called until it is set.
  IF _base IS NULL OR _secret IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT net.http_post(
    url := _base || '/api/public/ops/cron?tick=' || _tick,
    headers := jsonb_build_object(
      'content-type', 'application/json',
      'x-ops-cron-secret', _secret
    ),
    body := jsonb_build_object('tick', _tick),
    timeout_milliseconds := 55000
  ) INTO _request_id;

  RETURN _request_id;
END;
$$;

REVOKE ALL ON FUNCTION private.run_ops_tick(text) FROM PUBLIC;

SELECT cron.unschedule(jobname) FROM cron.job WHERE jobname IN ('ops_tick_frequent', 'ops_tick_daily');

SELECT cron.schedule('ops_tick_frequent', '0 * * * *', $$SELECT private.run_ops_tick('frequent')$$);
SELECT cron.schedule('ops_tick_daily', '10 2 * * *', $$SELECT private.run_ops_tick('daily')$$);