GRANT EXECUTE ON FUNCTION private.teaches_student(uuid, uuid) TO authenticated;
REVOKE ALL ON FUNCTION private.teaches_student(uuid, uuid) FROM PUBLIC, anon;