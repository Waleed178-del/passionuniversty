
CREATE TYPE public.library_copy_condition AS ENUM ('good','worn','damaged','missing','withdrawn');
CREATE TYPE public.library_loan_status AS ENUM ('active','returned');
CREATE TYPE public.library_reservation_status AS ENUM ('waiting','ready_for_pickup','cancelled','fulfilled');
CREATE TYPE public.library_incident_type AS ENUM ('lost','damaged','write_off');

CREATE OR REPLACE FUNCTION private.is_library_staff(_uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT private.has_role(_uid,'super_admin')
      OR private.has_role(_uid,'admin')
      OR private.has_role(_uid,'registrar')
      OR private.has_role(_uid,'staff');
$$;

CREATE TABLE public.library_titles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title_ar text NOT NULL,
  title_en text NOT NULL,
  author text,
  isbn text,
  subject text,
  language text NOT NULL DEFAULT 'ar',
  shelf_location text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX library_titles_search_idx ON public.library_titles (title_en, title_ar);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.library_titles TO authenticated;
GRANT ALL ON public.library_titles TO service_role;
ALTER TABLE public.library_titles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Everyone signed in reads the catalogue" ON public.library_titles
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Library staff manage titles" ON public.library_titles
  FOR ALL TO authenticated
  USING (private.is_library_staff(auth.uid()))
  WITH CHECK (private.is_library_staff(auth.uid()));

CREATE TABLE public.library_copies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title_id uuid NOT NULL REFERENCES public.library_titles(id) ON DELETE CASCADE,
  barcode text NOT NULL UNIQUE,
  condition public.library_copy_condition NOT NULL DEFAULT 'good',
  acquired_on date,
  condition_checked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX library_copies_title_idx ON public.library_copies (title_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.library_copies TO authenticated;
GRANT ALL ON public.library_copies TO service_role;
ALTER TABLE public.library_copies ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Everyone signed in reads copies" ON public.library_copies
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Library staff manage copies" ON public.library_copies
  FOR ALL TO authenticated
  USING (private.is_library_staff(auth.uid()))
  WITH CHECK (private.is_library_staff(auth.uid()));

CREATE TABLE public.library_loans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  copy_id uuid NOT NULL REFERENCES public.library_copies(id) ON DELETE RESTRICT,
  borrower_id uuid NOT NULL,
  borrowed_on date NOT NULL DEFAULT current_date,
  due_on date NOT NULL,
  returned_at timestamptz,
  renewals integer NOT NULL DEFAULT 0,
  last_renewed_at timestamptz,
  status public.library_loan_status NOT NULL DEFAULT 'active',
  issued_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX library_loans_one_active_per_copy
  ON public.library_loans (copy_id) WHERE status = 'active';
CREATE INDEX library_loans_borrower_idx ON public.library_loans (borrower_id, status);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.library_loans TO authenticated;
GRANT ALL ON public.library_loans TO service_role;
ALTER TABLE public.library_loans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Library staff manage loans" ON public.library_loans
  FOR ALL TO authenticated
  USING (private.is_library_staff(auth.uid()))
  WITH CHECK (private.is_library_staff(auth.uid()));
CREATE POLICY "Borrowers read own loans" ON public.library_loans
  FOR SELECT TO authenticated USING (borrower_id = auth.uid());

CREATE TABLE public.library_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title_id uuid NOT NULL REFERENCES public.library_titles(id) ON DELETE CASCADE,
  borrower_id uuid NOT NULL,
  status public.library_reservation_status NOT NULL DEFAULT 'waiting',
  ready_at timestamptz,
  hold_expires_at timestamptz,
  cancelled_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX library_reservations_one_open_per_title
  ON public.library_reservations (title_id, borrower_id)
  WHERE status IN ('waiting','ready_for_pickup');
GRANT SELECT, INSERT, UPDATE, DELETE ON public.library_reservations TO authenticated;
GRANT ALL ON public.library_reservations TO service_role;
ALTER TABLE public.library_reservations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Library staff manage reservations" ON public.library_reservations
  FOR ALL TO authenticated
  USING (private.is_library_staff(auth.uid()))
  WITH CHECK (private.is_library_staff(auth.uid()));
CREATE POLICY "Borrowers read own reservations" ON public.library_reservations
  FOR SELECT TO authenticated USING (borrower_id = auth.uid());
CREATE POLICY "Borrowers place own reservations" ON public.library_reservations
  FOR INSERT TO authenticated WITH CHECK (borrower_id = auth.uid());
CREATE POLICY "Borrowers cancel own reservations" ON public.library_reservations
  FOR UPDATE TO authenticated
  USING (borrower_id = auth.uid())
  WITH CHECK (borrower_id = auth.uid());

CREATE TABLE public.library_incidents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  copy_id uuid NOT NULL REFERENCES public.library_copies(id) ON DELETE CASCADE,
  incident_type public.library_incident_type NOT NULL,
  reported_by uuid,
  borrower_id uuid,
  description text,
  charge_applied boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.library_incidents TO authenticated;
GRANT ALL ON public.library_incidents TO service_role;
ALTER TABLE public.library_incidents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Library staff manage incidents" ON public.library_incidents
  FOR ALL TO authenticated
  USING (private.is_library_staff(auth.uid()))
  WITH CHECK (private.is_library_staff(auth.uid()));

CREATE TRIGGER library_titles_updated_at BEFORE UPDATE ON public.library_titles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER library_copies_updated_at BEFORE UPDATE ON public.library_copies
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER library_loans_updated_at BEFORE UPDATE ON public.library_loans
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER library_reservations_updated_at BEFORE UPDATE ON public.library_reservations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER library_incidents_updated_at BEFORE UPDATE ON public.library_incidents
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.validate_library_loan()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  cond public.library_copy_condition;
  is_staff boolean;
  max_items integer;
  max_renewals integer;
  held integer;
  overdue_count integer;
  reserved integer;
  title uuid;
BEGIN
  SELECT c.condition, c.title_id INTO cond, title
  FROM public.library_copies c WHERE c.id = NEW.copy_id;

  is_staff := NOT private.has_role(NEW.borrower_id, 'student');
  max_items := CASE WHEN is_staff THEN 10 ELSE 5 END;
  max_renewals := CASE WHEN is_staff THEN 2147483647 ELSE 2 END;

  IF TG_OP = 'INSERT' OR NEW.status = 'active' THEN
    IF cond IN ('damaged','missing','withdrawn') THEN
      RAISE EXCEPTION 'This copy is marked % and cannot be lent.', cond;
    END IF;
  END IF;

  IF TG_OP = 'INSERT' THEN
    SELECT count(*) INTO overdue_count FROM public.library_loans l
    WHERE l.borrower_id = NEW.borrower_id AND l.status = 'active'
      AND current_date > l.due_on + 3;
    IF overdue_count > 0 THEN
      RAISE EXCEPTION 'This borrower has an overdue item and cannot borrow again until it is returned.';
    END IF;

    SELECT count(*) INTO held FROM public.library_loans l
    WHERE l.borrower_id = NEW.borrower_id AND l.status = 'active';
    IF held >= max_items THEN
      RAISE EXCEPTION 'Borrowing limit reached (% items).', max_items;
    END IF;

    IF NEW.due_on IS NULL THEN
      NEW.due_on := current_date + CASE WHEN is_staff THEN 42 ELSE 21 END;
    END IF;
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.renewals > OLD.renewals THEN
    IF OLD.status <> 'active' THEN
      RAISE EXCEPTION 'Only an active loan can be renewed.';
    END IF;
    IF current_date > OLD.due_on THEN
      RAISE EXCEPTION 'An overdue loan cannot be renewed.';
    END IF;
    IF NEW.renewals > max_renewals THEN
      RAISE EXCEPTION 'Renewal limit reached (% renewals).', max_renewals;
    END IF;
    SELECT count(*) INTO reserved FROM public.library_reservations r
    WHERE r.title_id = title AND r.status IN ('waiting','ready_for_pickup');
    IF reserved > 0 THEN
      RAISE EXCEPTION 'Someone is waiting for this title, so it cannot be renewed.';
    END IF;
    NEW.due_on := current_date + CASE WHEN is_staff THEN 42 ELSE 21 END;
    NEW.last_renewed_at := now();
  END IF;

  IF NEW.returned_at IS NOT NULL THEN
    NEW.status := 'returned';
  END IF;

  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.validate_library_loan() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER validate_library_loan
  BEFORE INSERT OR UPDATE ON public.library_loans
  FOR EACH ROW EXECUTE FUNCTION public.validate_library_loan();

-- When a copy comes back, the longest-waiting reservation gets a 7-day hold.
CREATE OR REPLACE FUNCTION public.promote_library_reservation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  title uuid;
  next_id uuid;
  waiter uuid;
BEGIN
  IF NEW.status = 'returned' AND COALESCE(OLD.status, 'active') = 'active' THEN
    SELECT c.title_id INTO title FROM public.library_copies c WHERE c.id = NEW.copy_id;
    SELECT r.id, r.borrower_id INTO next_id, waiter
    FROM public.library_reservations r
    WHERE r.title_id = title AND r.status = 'waiting'
    ORDER BY r.created_at
    LIMIT 1;
    IF next_id IS NOT NULL THEN
      UPDATE public.library_reservations
         SET status = 'ready_for_pickup',
             ready_at = now(),
             hold_expires_at = now() + interval '7 days'
       WHERE id = next_id;
      INSERT INTO public.notifications (user_id, source_system, title, message, link)
      VALUES (waiter, 'sis', 'Your reserved item is ready', 'Collect it within 7 days.', '/library');
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.promote_library_reservation() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER promote_library_reservation
  AFTER UPDATE ON public.library_loans
  FOR EACH ROW EXECUTE FUNCTION public.promote_library_reservation();

-- A written-off copy can never be lent again.
CREATE OR REPLACE FUNCTION public.apply_library_incident()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.library_copies
     SET condition = CASE NEW.incident_type
                       WHEN 'lost' THEN 'missing'::public.library_copy_condition
                       WHEN 'damaged' THEN 'damaged'::public.library_copy_condition
                       ELSE 'withdrawn'::public.library_copy_condition
                     END,
         condition_checked_at = now()
   WHERE id = NEW.copy_id;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.apply_library_incident() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER apply_library_incident
  AFTER INSERT ON public.library_incidents
  FOR EACH ROW EXECUTE FUNCTION public.apply_library_incident();
