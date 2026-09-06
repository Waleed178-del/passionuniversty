
CREATE TYPE public.scholarship_kind AS ENUM ('percentage', 'fixed', 'full_waiver');
CREATE TYPE public.scholarship_award_status AS ENUM ('proposed', 'approved', 'active', 'ended', 'revoked', 'rejected');
CREATE TYPE public.scholarship_appeal_status AS ENUM ('submitted', 'reviewed', 'upheld', 'denied');

CREATE TABLE public.scholarship_programmes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name_ar text NOT NULL,
  name_en text NOT NULL,
  funder text,
  kind public.scholarship_kind NOT NULL DEFAULT 'percentage',
  value numeric(14,2) NOT NULL DEFAULT 0,
  starts_on date,
  ends_on date,
  seats_per_term integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  display_order integer NOT NULL DEFAULT 0,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.scholarship_programmes TO authenticated;
GRANT ALL ON public.scholarship_programmes TO service_role;
ALTER TABLE public.scholarship_programmes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in users read programmes" ON public.scholarship_programmes
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Registry and finance manage programmes" ON public.scholarship_programmes
  FOR ALL TO authenticated
  USING (private.is_registry_officer(auth.uid()) OR private.is_finance_staff(auth.uid()))
  WITH CHECK (private.is_registry_officer(auth.uid()) OR private.is_finance_staff(auth.uid()));

CREATE TABLE public.scholarship_awards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  programme_id uuid NOT NULL REFERENCES public.scholarship_programmes(id) ON DELETE RESTRICT,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  term_id uuid NOT NULL REFERENCES public.academic_terms(id) ON DELETE RESTRICT,
  proposed_amount numeric(14,2) NOT NULL DEFAULT 0,
  final_amount numeric(14,2),
  status public.scholarship_award_status NOT NULL DEFAULT 'proposed',
  proposed_by uuid,
  decided_by uuid,
  decided_at timestamptz,
  decision_reason text,
  overlap_reason text,
  appeal_deadline timestamptz,
  invoice_line_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX scholarship_awards_student_idx ON public.scholarship_awards (student_id, term_id);
CREATE INDEX scholarship_awards_status_idx ON public.scholarship_awards (status, created_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.scholarship_awards TO authenticated;
GRANT ALL ON public.scholarship_awards TO service_role;
ALTER TABLE public.scholarship_awards ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Finance and registry manage awards" ON public.scholarship_awards
  FOR ALL TO authenticated
  USING (private.is_finance_staff(auth.uid()) OR private.is_registry_officer(auth.uid()))
  WITH CHECK (private.is_finance_staff(auth.uid()) OR private.is_registry_officer(auth.uid()));
CREATE POLICY "Students read own awards" ON public.scholarship_awards
  FOR SELECT TO authenticated USING (private.owns_student_row(auth.uid(), student_id));

CREATE TABLE public.scholarship_appeals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  award_id uuid NOT NULL REFERENCES public.scholarship_awards(id) ON DELETE CASCADE,
  statement text NOT NULL,
  contact text,
  status public.scholarship_appeal_status NOT NULL DEFAULT 'submitted',
  submitted_by uuid,
  reviewer_id uuid,
  reviewer_notes text,
  outcome_reason text,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX scholarship_appeals_award_idx ON public.scholarship_appeals (award_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.scholarship_appeals TO authenticated;
GRANT ALL ON public.scholarship_appeals TO service_role;
ALTER TABLE public.scholarship_appeals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Finance reviews appeals" ON public.scholarship_appeals
  FOR ALL TO authenticated
  USING (private.is_finance_staff(auth.uid()))
  WITH CHECK (private.is_finance_staff(auth.uid()));
CREATE POLICY "Students read own appeals" ON public.scholarship_appeals
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.scholarship_awards a
    WHERE a.id = award_id AND private.owns_student_row(auth.uid(), a.student_id)
  ));
CREATE POLICY "Students file own appeals" ON public.scholarship_appeals
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.scholarship_awards a
    WHERE a.id = award_id AND private.owns_student_row(auth.uid(), a.student_id)
  ));

CREATE TRIGGER scholarship_programmes_updated_at BEFORE UPDATE ON public.scholarship_programmes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER scholarship_awards_updated_at BEFORE UPDATE ON public.scholarship_awards
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER scholarship_appeals_updated_at BEFORE UPDATE ON public.scholarship_appeals
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Tuition billed to a student for one term (positive invoice lines only).
CREATE OR REPLACE FUNCTION public.term_tuition_total(_student_id uuid, _term_id uuid)
RETURNS numeric
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(SUM(l.line_total), 0)
  FROM public.invoice_lines l
  JOIN public.invoices i ON i.id = l.invoice_id
  WHERE i.student_id = _student_id
    AND i.term_id = _term_id
    AND i.status <> 'cancelled'
    AND l.line_total > 0
$$;
REVOKE EXECUTE ON FUNCTION public.term_tuition_total(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.term_tuition_total(uuid, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.validate_scholarship_award()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  cap numeric(14,2);
  amount numeric(14,2);
  seats integer;
  taken integer;
  live_status public.scholarship_award_status[] := ARRAY['approved','active']::public.scholarship_award_status[];
BEGIN
  amount := COALESCE(NEW.final_amount, NEW.proposed_amount, 0);
  IF amount < 0 THEN
    RAISE EXCEPTION 'A scholarship amount cannot be negative.';
  END IF;

  cap := public.term_tuition_total(NEW.student_id, NEW.term_id);
  IF cap > 0 AND amount > cap THEN
    RAISE EXCEPTION 'Scholarship amount % exceeds the tuition billed for this term (%).', amount, cap;
  END IF;

  IF NEW.status = ANY(live_status) THEN
    SELECT p.seats_per_term INTO seats
    FROM public.scholarship_programmes p WHERE p.id = NEW.programme_id;

    IF COALESCE(seats, 0) > 0 THEN
      SELECT count(*) INTO taken
      FROM public.scholarship_awards a
      WHERE a.programme_id = NEW.programme_id
        AND a.term_id = NEW.term_id
        AND a.status = ANY(live_status)
        AND a.id <> NEW.id;
      IF taken >= seats THEN
        RAISE EXCEPTION 'No seats left on this programme for this term (% of % used).', taken, seats;
      END IF;
    END IF;

    IF EXISTS (
      SELECT 1 FROM public.scholarship_awards a
      WHERE a.student_id = NEW.student_id
        AND a.term_id = NEW.term_id
        AND a.status = ANY(live_status)
        AND a.id <> NEW.id
    ) AND COALESCE(btrim(NEW.overlap_reason), '') = '' THEN
      RAISE EXCEPTION 'This student already holds a live award for this term; a written reason is required.';
    END IF;
  END IF;

  IF NEW.status IN ('rejected','revoked') THEN
    IF COALESCE(btrim(NEW.decision_reason), '') = '' THEN
      RAISE EXCEPTION 'A reason is required when rejecting or revoking an award.';
    END IF;
    IF NEW.appeal_deadline IS NULL THEN
      NEW.appeal_deadline := now() + interval '14 days';
    END IF;
    IF NEW.decided_at IS NULL THEN
      NEW.decided_at := now();
    END IF;
  END IF;

  RETURN NEW;
END;
$$;
CREATE TRIGGER validate_scholarship_award
  BEFORE INSERT OR UPDATE ON public.scholarship_awards
  FOR EACH ROW EXECUTE FUNCTION public.validate_scholarship_award();

CREATE OR REPLACE FUNCTION public.validate_scholarship_appeal()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  a public.scholarship_awards%ROWTYPE;
BEGIN
  SELECT * INTO a FROM public.scholarship_awards WHERE id = NEW.award_id;
  IF a.id IS NULL THEN
    RAISE EXCEPTION 'Unknown award.';
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF a.status NOT IN ('rejected','revoked') THEN
      RAISE EXCEPTION 'Only a rejected or revoked award can be appealed.';
    END IF;
    IF a.appeal_deadline IS NOT NULL AND now() > a.appeal_deadline THEN
      RAISE EXCEPTION 'The 14-day window to appeal this decision has closed.';
    END IF;
    IF EXISTS (SELECT 1 FROM public.scholarship_appeals x WHERE x.award_id = NEW.award_id) THEN
      RAISE EXCEPTION 'An appeal has already been filed for this award.';
    END IF;
  END IF;
  IF NEW.status IN ('upheld','denied') THEN
    IF COALESCE(btrim(NEW.outcome_reason), '') = '' THEN
      RAISE EXCEPTION 'A reason is required when deciding an appeal.';
    END IF;
    IF NEW.decided_at IS NULL THEN
      NEW.decided_at := now();
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER validate_scholarship_appeal
  BEFORE INSERT OR UPDATE ON public.scholarship_appeals
  FOR EACH ROW EXECUTE FUNCTION public.validate_scholarship_appeal();
