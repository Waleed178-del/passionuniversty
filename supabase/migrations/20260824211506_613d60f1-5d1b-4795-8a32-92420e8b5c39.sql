-- 1. Remove financial tables from the realtime publication so change events
-- for invoices/payment_records are never fanned out to subscribers.
do $$
begin
  if exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'invoices'
  ) then
    alter publication supabase_realtime drop table public.invoices;
  end if;
  if exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'payment_records'
  ) then
    alter publication supabase_realtime drop table public.payment_records;
  end if;
end $$;

-- 2. Scope media bucket UPDATE/DELETE to folder ownership, consistent with the
-- INSERT policy: owner anywhere, staff/super_admin in cms/, staff/super_admin
-- or the course instructor in course/<course_id>/.
drop policy if exists "Content authors update media" on storage.objects;
create policy "Content authors update media" on storage.objects
for update to authenticated
using (
  bucket_id = 'media'
  and (
    owner = auth.uid()
    or ((storage.foldername(name))[1] = 'cms'
        and (private.has_role(auth.uid(),'staff') or private.has_role(auth.uid(),'super_admin')))
    or ((storage.foldername(name))[1] = 'course'
        and private.uuid_or_null((storage.foldername(name))[2]) is not null
        and (private.has_role(auth.uid(),'staff')
             or private.has_role(auth.uid(),'super_admin')
             or private.is_instructor_of_course(auth.uid(), private.uuid_or_null((storage.foldername(name))[2]))))
  )
)
with check (
  bucket_id = 'media'
  and (
    owner = auth.uid()
    or ((storage.foldername(name))[1] = 'cms'
        and (private.has_role(auth.uid(),'staff') or private.has_role(auth.uid(),'super_admin')))
    or ((storage.foldername(name))[1] = 'course'
        and private.uuid_or_null((storage.foldername(name))[2]) is not null
        and (private.has_role(auth.uid(),'staff')
             or private.has_role(auth.uid(),'super_admin')
             or private.is_instructor_of_course(auth.uid(), private.uuid_or_null((storage.foldername(name))[2]))))
  )
);

drop policy if exists "Content authors delete media" on storage.objects;
create policy "Content authors delete media" on storage.objects
for delete to authenticated
using (
  bucket_id = 'media'
  and (
    owner = auth.uid()
    or ((storage.foldername(name))[1] = 'cms'
        and (private.has_role(auth.uid(),'staff') or private.has_role(auth.uid(),'super_admin')))
    or ((storage.foldername(name))[1] = 'course'
        and private.uuid_or_null((storage.foldername(name))[2]) is not null
        and (private.has_role(auth.uid(),'staff')
             or private.has_role(auth.uid(),'super_admin')
             or private.is_instructor_of_course(auth.uid(), private.uuid_or_null((storage.foldername(name))[2]))))
  )
);