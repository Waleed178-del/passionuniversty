-- Internal definer helpers, not exposed via the API schema
CREATE OR REPLACE FUNCTION private.is_registry_officer(_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT private.has_role(_uid,'super_admin')
      OR private.has_role(_uid,'student_affairs')
      OR private.has_role(_uid,'registrar');
$$;

CREATE OR REPLACE FUNCTION private.is_support_agent(_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT private.has_role(_uid,'super_admin')
      OR private.has_role(_uid,'staff')
      OR private.has_role(_uid,'student_affairs');
$$;

REVOKE ALL ON FUNCTION private.is_registry_officer(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.is_support_agent(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.is_registry_officer(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_support_agent(uuid) TO authenticated, service_role;

-- Public wrappers keep existing policies working but are no longer SECURITY DEFINER
CREATE OR REPLACE FUNCTION public.is_registry_officer(_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT private.is_registry_officer(_uid);
$$;

CREATE OR REPLACE FUNCTION public.is_support_agent(_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT private.is_support_agent(_uid);
$$;

REVOKE ALL ON FUNCTION public.is_registry_officer(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_support_agent(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_registry_officer(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_support_agent(uuid) TO authenticated, service_role;

-- Strip leftover PUBLIC execute on internal helpers
REVOKE ALL ON FUNCTION private.is_finance_staff(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.is_instructor_of_course(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.owns_student_row(uuid, uuid) FROM PUBLIC, anon;
