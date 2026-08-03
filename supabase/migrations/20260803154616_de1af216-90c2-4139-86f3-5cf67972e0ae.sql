alter function public.is_registrar(uuid) rename to is_finance_staff;
alter function public.is_finance_staff(uuid) set schema private;
alter function public.is_instructor_of_course(uuid, uuid) set schema private;
alter function public.owns_student_row(uuid, uuid) set schema private;

revoke all on function private.is_finance_staff(uuid) from anon;
revoke all on function private.is_instructor_of_course(uuid, uuid) from anon;
revoke all on function private.owns_student_row(uuid, uuid) from anon;