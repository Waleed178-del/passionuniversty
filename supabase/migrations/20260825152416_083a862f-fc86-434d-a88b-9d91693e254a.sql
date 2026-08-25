
-- Founder registry: the two fixed super-admin accounts (by email).
CREATE OR REPLACE FUNCTION public.is_founder(_uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM auth.users
    WHERE id = _uid
      AND lower(email) IN (
        'waleed.halaoua.dbxv@gmail.com',
        'abd1.attar@gmail.com'
      )
  )
$$;

REVOKE EXECUTE ON FUNCTION public.is_founder(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_founder(uuid) TO service_role;

-- Trigger: protect founder accounts and restrict role changes to founders.
CREATE OR REPLACE FUNCTION public.protect_founder_roles()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target uuid := COALESCE(NEW.user_id, OLD.user_id);
BEGIN
  -- Founders can never lose the super_admin role.
  IF TG_OP IN ('UPDATE', 'DELETE')
     AND OLD.role = 'super_admin'
     AND public.is_founder(OLD.user_id)
     AND (TG_OP = 'DELETE' OR NEW.role <> 'super_admin' OR NEW.user_id <> OLD.user_id)
  THEN
    RAISE EXCEPTION 'founder_super_admin_immutable';
  END IF;

  -- Only founders may modify the roles table at all (when acting as a user;
  -- service_role / background jobs have auth.uid() = NULL and pass through).
  IF auth.uid() IS NOT NULL AND NOT public.is_founder(auth.uid()) THEN
    RAISE EXCEPTION 'only_founders_manage_roles';
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS protect_founder_roles ON public.user_roles;
CREATE TRIGGER protect_founder_roles
BEFORE INSERT OR UPDATE OR DELETE ON public.user_roles
FOR EACH ROW EXECUTE FUNCTION public.protect_founder_roles();

