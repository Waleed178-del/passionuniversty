create or replace function private.has_office_hour_booking(_uid uuid, _slot uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.office_hour_bookings b
    where b.slot_id = _slot and b.student_user_id = _uid
  )
$$;

create or replace function private.owns_office_hour_slot(_uid uuid, _slot uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.office_hour_slots s
    where s.id = _slot and s.teacher_id = _uid
  )
$$;

revoke all on function private.has_office_hour_booking(uuid, uuid) from public, anon;
revoke all on function private.owns_office_hour_slot(uuid, uuid) from public, anon;
grant execute on function private.has_office_hour_booking(uuid, uuid) to authenticated;
grant execute on function private.owns_office_hour_slot(uuid, uuid) to authenticated;

drop policy if exists "Members read bookable office hour slots" on public.office_hour_slots;
create policy "Members read bookable office hour slots"
on public.office_hour_slots for select to authenticated
using (
  private.is_approved(auth.uid())
  and ((is_open and ends_at > now()) or private.has_office_hour_booking(auth.uid(), id))
);

drop policy if exists "Slot owners manage office hour bookings" on public.office_hour_bookings;
create policy "Slot owners manage office hour bookings"
on public.office_hour_bookings for all to authenticated
using (private.is_account_admin(auth.uid()) or private.owns_office_hour_slot(auth.uid(), slot_id))
with check (private.is_account_admin(auth.uid()) or private.owns_office_hour_slot(auth.uid(), slot_id));

grant execute on function private.is_teaching_staff(uuid) to authenticated;