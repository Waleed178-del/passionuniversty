CREATE TYPE public.alumni_outreach_status AS ENUM ('pending','approved','rejected');

ALTER TABLE public.alumni_outreach
  ADD COLUMN status public.alumni_outreach_status NOT NULL DEFAULT 'pending',
  ADD COLUMN requested_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN decided_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN decided_at timestamptz,
  ADD COLUMN decision_note text;

UPDATE public.alumni_outreach
   SET status = 'approved',
       requested_by = contacted_by,
       decided_by = contacted_by,
       decided_at = contacted_at
 WHERE decided_at IS NULL;

CREATE INDEX IF NOT EXISTS alumni_outreach_status_idx
  ON public.alumni_outreach (status, created_at DESC);

CREATE OR REPLACE FUNCTION public.enforce_alumni_outreach_approval()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  consented boolean;
BEGIN
  IF NEW.status <> 'pending' AND (TG_OP = 'INSERT' OR OLD.status = 'pending') THEN
    IF NEW.decided_by IS NULL THEN
      RAISE EXCEPTION 'An outreach decision must record who made it.';
    END IF;
    IF NEW.decided_by = COALESCE(NEW.requested_by, NEW.contacted_by) THEN
      RAISE EXCEPTION 'An outreach request cannot be approved by the person who requested it.';
    END IF;
    IF NEW.status = 'approved' THEN
      SELECT a.contact_consent INTO consented FROM public.alumni a WHERE a.id = NEW.alumni_id;
      IF NOT COALESCE(consented, false) THEN
        RAISE EXCEPTION 'This graduate has not consented to being contacted.';
      END IF;
    END IF;
    NEW.decided_at := COALESCE(NEW.decided_at, now());
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.status <> 'pending' AND NEW.status <> OLD.status THEN
    RAISE EXCEPTION 'An outreach decision is final.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_alumni_outreach_approval ON public.alumni_outreach;
CREATE TRIGGER enforce_alumni_outreach_approval
BEFORE INSERT OR UPDATE ON public.alumni_outreach
FOR EACH ROW EXECUTE FUNCTION public.enforce_alumni_outreach_approval();