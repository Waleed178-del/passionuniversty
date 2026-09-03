CREATE OR REPLACE FUNCTION public.has_permission(_user_id uuid, _resource text, _action text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.roles_permissions rp ON rp.role = ur.role
    WHERE ur.user_id = _user_id
      AND (rp.resource = _resource OR rp.resource = '*')
      AND (rp.action = _action OR rp.action = '*')
  )
$$;

REVOKE ALL ON FUNCTION public.has_permission(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_permission(uuid, text, text) TO authenticated, service_role;

INSERT INTO public.roles_permissions (role, resource, action)
SELECT r::public.app_role, 'national_id', 'read_full'
FROM (VALUES ('admin'), ('registrar'), ('student_affairs'), ('staff')) AS v(r)
WHERE NOT EXISTS (
  SELECT 1 FROM public.roles_permissions rp
  WHERE rp.role = v.r::public.app_role AND rp.resource = 'national_id' AND rp.action = 'read_full'
);