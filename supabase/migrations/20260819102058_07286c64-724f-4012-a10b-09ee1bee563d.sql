-- The unique index on invoice_lines.enrollment_id is partial, so ON CONFLICT
-- must repeat its predicate for Postgres to infer it.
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
  ON CONFLICT (enrollment_id) WHERE enrollment_id IS NOT NULL DO NOTHING;

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.bill_enrollment() FROM PUBLIC, anon, authenticated;
