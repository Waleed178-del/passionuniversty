REVOKE ALL ON FUNCTION private.is_grader(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.is_registrar(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.owns_attempt(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.is_enrolled_in_course(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_grader(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_registrar(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.owns_attempt(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_enrolled_in_course(uuid, uuid) TO authenticated, service_role;
