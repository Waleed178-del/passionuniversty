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
);
