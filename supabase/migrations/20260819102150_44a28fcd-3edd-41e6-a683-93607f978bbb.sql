-- A BEFORE DELETE trigger returning NULL cancels the delete; it must return OLD.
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
  RETURN OLD;
END;
$$;

REVOKE ALL ON FUNCTION public.unbill_enrollment() FROM PUBLIC, anon, authenticated;
