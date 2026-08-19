-- ============================================================
-- Gap 3: automatic tuition invoicing on registration
-- Gap 4: seat capacity enforcement on the direct enrollment path
-- ============================================================

-- ---------- link a tuition line back to its enrollment ----------
ALTER TABLE public.invoice_lines
  ADD COLUMN IF NOT EXISTS enrollment_id uuid REFERENCES public.enrollments(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS invoice_lines_enrollment_unique
  ON public.invoice_lines (enrollment_id)
  WHERE enrollment_id IS NOT NULL;

-- ---------- Gap 4: capacity ----------
-- Capacity is a physical limit, so it applies to every writer including the
-- service role. `allocate_preference_round` already checks seats under its own
-- advisory lock, so this is a backstop for the manual registration path.
CREATE OR REPLACE FUNCTION public.enforce_enrollment_capacity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  seats integer;
  taken integer;
BEGIN
  -- Lock the sections for this course+term so two concurrent inserts cannot
  -- both read the same free seat.
  SELECT COALESCE(SUM(o.capacity), 0) INTO seats
  FROM (
    SELECT id, capacity FROM public.course_offerings
     WHERE course_id = NEW.course_id AND term_id = NEW.term_id
     ORDER BY id
     FOR UPDATE
  ) o;

  -- No section published for this course+term: nothing to cap against.
  IF seats = 0 THEN
    RETURN NEW;
  END IF;

  SELECT count(*) INTO taken
  FROM public.enrollments
  WHERE course_id = NEW.course_id AND term_id = NEW.term_id;

  IF taken >= seats THEN
    RAISE EXCEPTION 'SECTION_FULL: % seats, % taken', seats, taken;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER enrollments_enforce_capacity
  BEFORE INSERT ON public.enrollments
  FOR EACH ROW EXECUTE FUNCTION public.enforce_enrollment_capacity();

-- Keep the denormalised counter and the open/closed flag honest.
CREATE OR REPLACE FUNCTION public.sync_offering_enrolled_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  cid uuid := COALESCE(NEW.course_id, OLD.course_id);
  tid uuid := COALESCE(NEW.term_id, OLD.term_id);
  taken integer;
BEGIN
  SELECT count(*) INTO taken
  FROM public.enrollments
  WHERE course_id = cid AND term_id = tid;

  UPDATE public.course_offerings o
     SET enrolled_count = taken,
         enrollment_status = CASE
           WHEN o.enrollment_status IN ('draft', 'cancelled') THEN o.enrollment_status
           WHEN taken >= o.capacity THEN 'closed'::public.offering_enrollment_status
           WHEN o.enrollment_status = 'closed' THEN 'open'::public.offering_enrollment_status
           ELSE o.enrollment_status
         END
   WHERE o.course_id = cid AND o.term_id = tid;

  RETURN NULL;
END;
$$;

CREATE TRIGGER enrollments_sync_offering_count
  AFTER INSERT OR DELETE ON public.enrollments
  FOR EACH ROW EXECUTE FUNCTION public.sync_offering_enrolled_count();

-- ---------- Gap 3: automated invoicing ----------
-- INV-YYYY-NNNN, serialised by an advisory lock so two registrations in flight
-- cannot mint the same number.
CREATE OR REPLACE FUNCTION public.next_invoice_number()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  prefix text := 'INV-' || to_char(now(), 'YYYY') || '-';
  last text;
  seq integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('invoice_number:' || prefix));

  SELECT invoice_number INTO last
  FROM public.invoices
  WHERE invoice_number LIKE prefix || '%'
  ORDER BY invoice_number DESC
  LIMIT 1;

  seq := COALESCE(NULLIF(regexp_replace(COALESCE(last, ''), '^.*-', ''), '')::int, 0) + 1;
  RETURN prefix || lpad(seq::text, 4, '0');
END;
$$;

-- Tuition price resolution order: the section's own per-credit rate, then the
-- term's active tuition schedule for the student's program, then a
-- program-agnostic schedule. No price configured means no automatic line.
CREATE OR REPLACE FUNCTION public.bill_enrollment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  crs record;
  sched record;
  per numeric;
  cur text;
  inv public.invoices;
  qty numeric;
  unit numeric;
BEGIN
  SELECT c.id, c.code, c.title_en, c.credits, c.program_id INTO crs
  FROM public.courses c WHERE c.id = NEW.course_id;
  IF crs.id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT o.per_credit_amount INTO per
  FROM public.course_offerings o
  WHERE o.course_id = NEW.course_id
    AND o.term_id = NEW.term_id
    AND o.per_credit_amount IS NOT NULL
  ORDER BY o.section_number
  LIMIT 1;

  SELECT * INTO sched
  FROM public.fee_schedules s
  WHERE s.term_id = NEW.term_id
    AND s.is_active
    AND s.category = 'tuition'
    AND (s.program_id = crs.program_id OR s.program_id IS NULL)
  ORDER BY (s.program_id IS NULL)
  LIMIT 1;

  cur := COALESCE(sched.currency, 'SYP');
  per := COALESCE(per, sched.per_credit_amount);

  IF per IS NOT NULL THEN
    qty := GREATEST(COALESCE(crs.credits, 0), 0);
    unit := per;
  ELSIF sched.flat_amount IS NOT NULL THEN
    qty := 1;
    unit := sched.flat_amount;
  ELSE
    RETURN NULL;
  END IF;

  IF qty <= 0 OR unit <= 0 THEN
    RETURN NULL;
  END IF;

  -- Reuse the student's open invoice for the term; only create one when needed.
  SELECT * INTO inv
  FROM public.invoices i
  WHERE i.student_id = NEW.student_id
    AND i.term_id = NEW.term_id
    AND i.currency = cur
    AND i.status IN ('draft', 'issued', 'partial', 'overdue')
  ORDER BY i.created_at
  LIMIT 1
  FOR UPDATE;

  IF inv.id IS NULL THEN
    INSERT INTO public.invoices (student_id, term_id, invoice_number, currency, status, notes)
    VALUES (NEW.student_id, NEW.term_id, public.next_invoice_number(), cur, 'draft',
            'Generated automatically on course registration')
    RETURNING * INTO inv;
  END IF;

  INSERT INTO public.invoice_lines (invoice_id, enrollment_id, description, quantity, unit_amount)
  VALUES (
    inv.id,
    NEW.id,
    crs.code || ' — ' || crs.title_en || ' (' || qty || ')',
    qty,
    unit
  )
  ON CONFLICT (enrollment_id) DO NOTHING;

  RETURN NULL;
END;
$$;

CREATE TRIGGER enrollments_bill
  AFTER INSERT ON public.enrollments
  FOR EACH ROW EXECUTE FUNCTION public.bill_enrollment();

-- Dropping a registration reverses its tuition line, but never rewrites an
-- invoice that has already been issued or partly paid.
CREATE OR REPLACE FUNCTION public.unbill_enrollment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  DELETE FROM public.invoice_lines l
  USING public.invoices i
  WHERE l.enrollment_id = OLD.id
    AND i.id = l.invoice_id
    AND i.status = 'draft';
  RETURN NULL;
END;
$$;

CREATE TRIGGER enrollments_unbill
  BEFORE DELETE ON public.enrollments
  FOR EACH ROW EXECUTE FUNCTION public.unbill_enrollment();

-- Trigger-only routines: never callable from the Data API.
REVOKE ALL ON FUNCTION public.enforce_enrollment_capacity() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sync_offering_enrolled_count() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bill_enrollment() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.unbill_enrollment() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.next_invoice_number() FROM PUBLIC, anon, authenticated;
