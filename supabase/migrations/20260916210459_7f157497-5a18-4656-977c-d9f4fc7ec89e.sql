-- 1. Restrict applicant-docs uploads to the exact expected object shape.
create or replace function private.is_valid_applicant_doc_path(_name text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select _name ~ '^intake/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/doc(Identity|Certificate|Photo)Path\.(pdf|png|jpg|jpeg)$'
$$;

grant execute on function private.is_valid_applicant_doc_path(text) to anon, authenticated, service_role;

drop policy if exists "applicant docs insert only" on storage.objects;

create policy "applicant docs insert only"
on storage.objects
for insert
to anon, authenticated
with check (
  bucket_id = 'applicant-docs'
  and (
    private.is_valid_applicant_doc_path(name)
    or (auth.uid() is not null and (storage.foldername(name))[1] = (auth.uid())::text)
  )
);

-- 2. Mirror the ownership clause from USING into WITH CHECK for media updates.
drop policy if exists "Content authors update media" on storage.objects;

create policy "Content authors update media"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'media'
  and (
    owner = auth.uid()
    or (
      (storage.foldername(name))[1] = 'cms'
      and (private.has_role(auth.uid(), 'staff'::app_role) or private.has_role(auth.uid(), 'super_admin'::app_role))
    )
    or (
      (storage.foldername(name))[1] = 'course'
      and private.course_exists(private.uuid_or_null((storage.foldername(name))[2]))
      and (
        private.has_role(auth.uid(), 'staff'::app_role)
        or private.has_role(auth.uid(), 'super_admin'::app_role)
        or private.is_instructor_of_course(auth.uid(), private.uuid_or_null((storage.foldername(name))[2]))
      )
    )
  )
)
with check (
  bucket_id = 'media'
  and owner = auth.uid()
  and (
    (
      (storage.foldername(name))[1] = 'cms'
      and (private.has_role(auth.uid(), 'staff'::app_role) or private.has_role(auth.uid(), 'super_admin'::app_role))
    )
    or (
      (storage.foldername(name))[1] = 'course'
      and private.course_exists(private.uuid_or_null((storage.foldername(name))[2]))
      and (
        private.has_role(auth.uid(), 'staff'::app_role)
        or private.has_role(auth.uid(), 'super_admin'::app_role)
        or private.is_instructor_of_course(auth.uid(), private.uuid_or_null((storage.foldername(name))[2]))
      )
    )
  )
);
