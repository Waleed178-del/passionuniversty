-- Correlation-id propagation for audit rows written by database triggers.
-- Server-function calls already carry `x-correlation-id`; rows inserted from
-- PL/pgSQL triggers had none, so a slice of the trail could not be tied back
-- to a request. This stamps the id at the database boundary instead.

CREATE OR REPLACE FUNCTION private.current_correlation_id()
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  _headers text;
  _id text;
BEGIN
  -- PostgREST exposes the incoming HTTP headers as a JSON GUC. It is absent
  -- for direct SQL sessions and for background jobs, hence the safe read.
  _headers := current_setting('request.headers', true);
  IF _headers IS NOT NULL AND _headers <> '' THEN
    BEGIN
      _id := nullif(_headers::json ->> 'x-correlation-id', '');
    EXCEPTION WHEN others THEN
      _id := NULL;
    END;
  END IF;

  -- Fallback: rows written inside one transaction share a code, so a trigger
  -- cascade stays groupable even when no request header was present.
  RETURN coalesce(_id, 'txid:' || pg_current_xact_id_if_assigned()::text, 'txid:none');
END;
$$;

REVOKE ALL ON FUNCTION private.current_correlation_id() FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.audit_log_stamp_correlation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.correlation_id IS NULL OR NEW.correlation_id = '' THEN
    NEW.correlation_id := private.current_correlation_id();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS audit_log_stamp_correlation_trg ON public.audit_log;
CREATE TRIGGER audit_log_stamp_correlation_trg
BEFORE INSERT ON public.audit_log
FOR EACH ROW EXECUTE FUNCTION public.audit_log_stamp_correlation();