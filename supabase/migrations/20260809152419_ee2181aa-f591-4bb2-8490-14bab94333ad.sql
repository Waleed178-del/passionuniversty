CREATE TABLE public.session_fingerprints (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  ua_hash text NOT NULL,
  ip_prefix text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','step_up_required','revoked')),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX session_fingerprints_user_idx ON public.session_fingerprints (user_id);

GRANT SELECT ON public.session_fingerprints TO authenticated;
GRANT ALL ON public.session_fingerprints TO service_role;

ALTER TABLE public.session_fingerprints ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own session fingerprints"
  ON public.session_fingerprints FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE TRIGGER session_fingerprints_set_updated_at
  BEFORE UPDATE ON public.session_fingerprints
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();