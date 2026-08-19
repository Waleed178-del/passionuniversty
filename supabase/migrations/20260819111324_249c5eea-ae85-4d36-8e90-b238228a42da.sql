create or replace function private.uuid_or_null(_txt text)
returns uuid language sql immutable set search_path = '' as $$
  select case when _txt ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    then _txt::uuid end;
$$;
revoke all on function private.uuid_or_null(text) from public;
grant execute on function private.uuid_or_null(text) to authenticated, service_role;

drop policy if exists "Content authors write media" on storage.objects;
create policy "Content authors write media" on storage.objects
for insert to authenticated
with check (
  bucket_id = 'media'
  and (
    ((storage.foldername(name))[1] = 'cms'
      and (private.has_role(auth.uid(),'staff') or private.has_role(auth.uid(),'super_admin')))
    or ((storage.foldername(name))[1] = 'course'
      and private.uuid_or_null((storage.foldername(name))[2]) is not null
      and (private.has_role(auth.uid(),'staff')
           or private.has_role(auth.uid(),'super_admin')
           or private.is_instructor_of_course(auth.uid(), private.uuid_or_null((storage.foldername(name))[2]))))
  )
);

drop policy if exists "Content authors update media" on storage.objects;
create policy "Content authors update media" on storage.objects
for update to authenticated
using (
  bucket_id = 'media'
  and (private.has_role(auth.uid(),'staff') or private.has_role(auth.uid(),'super_admin') or owner = auth.uid())
)
with check (
  bucket_id = 'media'
  and (private.has_role(auth.uid(),'staff') or private.has_role(auth.uid(),'super_admin') or owner = auth.uid())
);

drop policy if exists "Content authors delete media" on storage.objects;
create policy "Content authors delete media" on storage.objects
for delete to authenticated
using (
  bucket_id = 'media'
  and (private.has_role(auth.uid(),'staff') or private.has_role(auth.uid(),'super_admin') or owner = auth.uid())
);

drop policy if exists "Scoped media read" on storage.objects;
create policy "Scoped media read" on storage.objects
for select to authenticated
using (
  bucket_id = 'media'
  and (
    private.has_role(auth.uid(),'staff')
    or private.has_role(auth.uid(),'super_admin')
    or owner = auth.uid()
    or (storage.foldername(name))[1] = 'cms'
    or ((storage.foldername(name))[1] = 'course'
        and private.uuid_or_null((storage.foldername(name))[2]) is not null
        and (private.is_instructor_of_course(auth.uid(), private.uuid_or_null((storage.foldername(name))[2]))
             or private.is_enrolled_in_course(auth.uid(), private.uuid_or_null((storage.foldername(name))[2]))))
  )
);