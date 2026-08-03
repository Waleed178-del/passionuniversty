DO $$ BEGIN
  CREATE TYPE public.email_status AS ENUM ('queued','sent','failed','skipped');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.email_outbox (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  to_email text NOT NULL,
  to_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  template text NOT NULL,
  locale text NOT NULL DEFAULT 'en',
  subject text NOT NULL,
  html_body text NOT NULL,
  text_body text NOT NULL,
  status public.email_status NOT NULL DEFAULT 'queued',
  error text,
  provider_message_id text,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS email_outbox_status_idx ON public.email_outbox (status, created_at DESC);
CREATE INDEX IF NOT EXISTS email_outbox_user_idx ON public.email_outbox (to_user_id, created_at DESC);

GRANT SELECT ON public.email_outbox TO authenticated;
GRANT ALL ON public.email_outbox TO service_role;

ALTER TABLE public.email_outbox ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Super admins read the email outbox" ON public.email_outbox;
CREATE POLICY "Super admins read the email outbox"
ON public.email_outbox FOR SELECT TO authenticated
USING (private.has_role(auth.uid(), 'super_admin'::public.app_role));