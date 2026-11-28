DROP POLICY IF EXISTS "Borrowers place own reservations" ON public.library_reservations;
CREATE POLICY "Borrowers place own reservations" ON public.library_reservations FOR INSERT TO authenticated
WITH CHECK (borrower_id = (select auth.uid()) AND status = 'waiting' AND ready_at IS NULL AND hold_expires_at IS NULL);

CREATE OR REPLACE FUNCTION private.guard_library_reservation_borrower_update()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR private.is_library_staff(auth.uid()) THEN
    RETURN NEW;
  END IF;
  IF NEW.ready_at IS DISTINCT FROM OLD.ready_at
     OR NEW.hold_expires_at IS DISTINCT FROM OLD.hold_expires_at
     OR NEW.borrower_id IS DISTINCT FROM OLD.borrower_id
     OR NEW.title_id IS DISTINCT FROM OLD.title_id
     OR (NEW.status IS DISTINCT FROM OLD.status AND NEW.status::text <> 'cancelled') THEN
    RAISE EXCEPTION 'Only library staff can change reservation status' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS guard_library_reservation_borrower_update ON public.library_reservations;
CREATE TRIGGER guard_library_reservation_borrower_update BEFORE UPDATE ON public.library_reservations
FOR EACH ROW EXECUTE FUNCTION private.guard_library_reservation_borrower_update();