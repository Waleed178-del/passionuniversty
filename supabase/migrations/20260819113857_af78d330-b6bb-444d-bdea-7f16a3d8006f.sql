CREATE OR REPLACE FUNCTION private.is_intake_reviewer(_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, private AS $$
  SELECT private.has_role(_uid,'super_admin')
      OR private.has_role(_uid,'student_affairs')
      OR private.has_role(_uid,'registrar');
$$;

CREATE OR REPLACE FUNCTION public.is_intake_reviewer(_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, private AS $$
  SELECT private.is_intake_reviewer(_uid);
$$;

REVOKE ALL ON public.national_id_registry FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION private.is_intake_reviewer(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.is_intake_reviewer(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_intake_reviewer(uuid) TO authenticated, service_role;