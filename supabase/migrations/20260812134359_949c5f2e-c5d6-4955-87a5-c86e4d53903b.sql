CREATE OR REPLACE FUNCTION public.enforce_max_two_roles()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  cnt integer;
BEGIN
  SELECT count(*) INTO cnt
  FROM public.user_roles
  WHERE user_id = NEW.user_id
    AND (TG_OP = 'INSERT' OR role <> OLD.role);

  IF cnt >= 2 THEN
    RAISE EXCEPTION 'max_two_roles: a user cannot have more than 2 roles';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_max_two_roles() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS enforce_max_two_roles_trg ON public.user_roles;
CREATE TRIGGER enforce_max_two_roles_trg
BEFORE INSERT OR UPDATE ON public.user_roles
FOR EACH ROW EXECUTE FUNCTION public.enforce_max_two_roles();