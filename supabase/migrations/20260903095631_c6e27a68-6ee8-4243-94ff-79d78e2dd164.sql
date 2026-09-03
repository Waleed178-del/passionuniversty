-- Phase 2/3: observability foundation.
-- Deliberately NOT partitioned: retention runs as bounded batched deletes from
-- the Phase 3 job framework, which keeps inserts unable to fail on a missing
-- partition at the cost of slightly more expensive pruning.

CREATE TABLE IF NOT EXISTS public.app_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  level text NOT NULL,
  event text NOT NULL,
  correlation_id text,
  user_id uuid,
  route text,
  duration_ms integer,
  error_code text,
  detail jsonb
);
GRANT SELECT ON public.app_events TO authenticated;
GRANT ALL ON public.app_events TO service_role;
ALTER TABLE public.app_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Operators read app events" ON public.app_events FOR SELECT TO authenticated
  USING (
    private.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR private.has_role(auth.uid(), 'admin'::public.app_role)
  );
CREATE INDEX IF NOT EXISTS app_events_created_idx ON public.app_events (created_at DESC);
CREATE INDEX IF NOT EXISTS app_events_level_created_idx ON public.app_events (level, created_at DESC);
CREATE INDEX IF NOT EXISTS app_events_correlation_idx ON public.app_events (correlation_id);

-- Append-only increments: no contention on a shared counter row.
CREATE TABLE IF NOT EXISTS public.app_metric_increments (
  id bigserial PRIMARY KEY,
  metric text NOT NULL,
  minute timestamptz NOT NULL,
  instance_id text NOT NULL DEFAULT 'unknown',
  value numeric NOT NULL DEFAULT 1,
  bucket text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.app_metric_increments TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.app_metric_increments_id_seq TO service_role;
ALTER TABLE public.app_metric_increments ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS app_metric_increments_metric_minute_idx
  ON public.app_metric_increments (metric, minute);

-- Rolled up by the scheduled job; the dashboard reads only this table.
CREATE TABLE IF NOT EXISTS public.app_metrics (
  metric text NOT NULL,
  minute timestamptz NOT NULL,
  count numeric NOT NULL DEFAULT 0,
  sum numeric NOT NULL DEFAULT 0,
  buckets jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (metric, minute)
);
GRANT SELECT ON public.app_metrics TO authenticated;
GRANT ALL ON public.app_metrics TO service_role;
ALTER TABLE public.app_metrics ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Operators read app metrics" ON public.app_metrics FOR SELECT TO authenticated
  USING (
    private.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR private.has_role(auth.uid(), 'admin'::public.app_role)
  );
CREATE INDEX IF NOT EXISTS app_metrics_minute_idx ON public.app_metrics (minute DESC);

CREATE TABLE IF NOT EXISTS public.job_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_name text NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  rows_affected integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'running',
  error text,
  correlation_id text
);
GRANT SELECT ON public.job_runs TO authenticated;
GRANT ALL ON public.job_runs TO service_role;
ALTER TABLE public.job_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Operators read job runs" ON public.job_runs FOR SELECT TO authenticated
  USING (
    private.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR private.has_role(auth.uid(), 'admin'::public.app_role)
  );
CREATE INDEX IF NOT EXISTS job_runs_name_started_idx ON public.job_runs (job_name, started_at DESC);

CREATE TABLE IF NOT EXISTS public.alert_state (
  alert_key text PRIMARY KEY,
  window_started_at timestamptz NOT NULL DEFAULT now(),
  hits integer NOT NULL DEFAULT 0,
  last_fired_at timestamptz,
  last_value numeric,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.alert_state TO authenticated;
GRANT ALL ON public.alert_state TO service_role;
ALTER TABLE public.alert_state ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Operators read alert state" ON public.alert_state FOR SELECT TO authenticated
  USING (
    private.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR private.has_role(auth.uid(), 'admin'::public.app_role)
  );

CREATE TABLE IF NOT EXISTS public.ops_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.ops_settings TO authenticated;
GRANT ALL ON public.ops_settings TO service_role;
ALTER TABLE public.ops_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Operators read ops settings" ON public.ops_settings FOR SELECT TO authenticated
  USING (
    private.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR private.has_role(auth.uid(), 'admin'::public.app_role)
  );

INSERT INTO public.ops_settings (key, value) VALUES
  ('audit_coverage_start', to_jsonb(now())),
  ('alert_recipients', '["waleed.halaoua.dbxv@gmail.com"]'::jsonb)
ON CONFLICT (key) DO NOTHING;

ALTER TABLE public.audit_log ADD COLUMN IF NOT EXISTS correlation_id text;
CREATE INDEX IF NOT EXISTS audit_log_correlation_idx ON public.audit_log (correlation_id);