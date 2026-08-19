-- Export/email history for billing documents
CREATE TABLE public.fee_export_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action text NOT NULL CHECK (action IN ('pdf_download','zip_download','csv_export','email')),
  scope text NOT NULL CHECK (scope IN ('invoice','receipt','mixed','fees')),
  filters jsonb NOT NULL DEFAULT '{}'::jsonb,
  document_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  document_numbers text[] NOT NULL DEFAULT '{}'::text[],
  document_count integer NOT NULL DEFAULT 0,
  succeeded_count integer NOT NULL DEFAULT 0,
  failed_count integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'success' CHECK (status IN ('success','partial','failed')),
  recipient text,
  detail text,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.fee_export_log TO authenticated;
GRANT ALL ON public.fee_export_log TO service_role;

ALTER TABLE public.fee_export_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users record their own exports"
  ON public.fee_export_log FOR INSERT TO authenticated
  WITH CHECK (actor_id = auth.uid());

CREATE POLICY "Finance staff read all exports, users read their own"
  ON public.fee_export_log FOR SELECT TO authenticated
  USING (
    actor_id = auth.uid()
    OR private.has_role(auth.uid(), 'staff')
    OR private.has_role(auth.uid(), 'registrar')
    OR private.has_role(auth.uid(), 'finance_staff')
    OR private.has_role(auth.uid(), 'super_admin')
  );

CREATE INDEX fee_export_log_actor_created_idx
  ON public.fee_export_log (actor_id, created_at DESC);
CREATE INDEX fee_export_log_created_idx ON public.fee_export_log (created_at DESC);

-- Reusable per-user filter presets for the fees screen
CREATE TABLE public.fee_filter_presets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 60),
  status text NOT NULL DEFAULT 'all',
  document_type text NOT NULL DEFAULT 'all' CHECK (document_type IN ('all','invoice','receipt')),
  issued_from date,
  issued_to date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, name)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.fee_filter_presets TO authenticated;
GRANT ALL ON public.fee_filter_presets TO service_role;

ALTER TABLE public.fee_filter_presets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage their own fee filter presets"
  ON public.fee_filter_presets FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE TRIGGER fee_filter_presets_set_updated_at
  BEFORE UPDATE ON public.fee_filter_presets
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();