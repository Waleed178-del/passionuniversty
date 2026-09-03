-- Office hours / meeting booking (Phase 4.3)

create table public.office_hour_templates (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid references public.courses(id) on delete set null,
  weekday smallint not null check (weekday between 0 and 6),
  start_time time not null,
  end_time time not null,
  slot_minutes smallint not null default 30 check (slot_minutes between 10 and 240),
  mode public.interview_mode not null default 'online',
  location_or_url text,
  horizon_days smallint not null default 28 check (horizon_days between 7 and 120),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint office_hour_templates_window check (end_time > start_time)
);

create table public.office_hour_slots (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users(id) on delete cascade,
  template_id uuid references public.office_hour_templates(id) on delete set null,
  course_id uuid references public.courses(id) on delete set null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  mode public.interview_mode not null default 'online',
  location_or_url text,
  note text,
  is_open boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint office_hour_slots_window check (ends_at > starts_at)
);

create table public.office_hour_bookings (
  id uuid primary key default gen_random_uuid(),
  slot_id uuid not null references public.office_hour_slots(id) on delete cascade,
  student_user_id uuid not null references auth.users(id) on delete cascade,
  student_id uuid references public.students(id) on delete set null,
  topic text,
  status text not null default 'booked'
    check (status in ('booked','cancelled','completed','no_show')),
  cancel_reason text,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One active booking per slot: correctness lives here, not in application code.
create unique index office_hour_bookings_slot_uq
  on public.office_hour_bookings (slot_id)
  where status = 'booked';

create unique index office_hour_slots_template_start_uq
  on public.office_hour_slots (template_id, starts_at)
  where template_id is not null;

create index office_hour_slots_teacher_start_idx
  on public.office_hour_slots (teacher_id, starts_at);
create index office_hour_slots_open_start_idx
  on public.office_hour_slots (starts_at) where is_open;
create index office_hour_bookings_student_idx
  on public.office_hour_bookings (student_user_id, created_at desc);

grant select, insert, update, delete on public.office_hour_templates to authenticated;
grant select, insert, update, delete on public.office_hour_slots to authenticated;
grant select, insert, update, delete on public.office_hour_bookings to authenticated;
grant all on public.office_hour_templates to service_role;
grant all on public.office_hour_slots to service_role;
grant all on public.office_hour_bookings to service_role;

alter table public.office_hour_templates enable row level security;
alter table public.office_hour_slots enable row level security;
alter table public.office_hour_bookings enable row level security;

-- Templates: owner or account admin.
create policy "Teachers manage own office hour templates"
  on public.office_hour_templates for all to authenticated
  using (teacher_id = auth.uid() or private.is_account_admin(auth.uid()))
  with check (teacher_id = auth.uid() or private.is_account_admin(auth.uid()));

-- Slots: owner/admin manage; approved members read open upcoming slots or slots they booked.
create policy "Teachers manage own office hour slots"
  on public.office_hour_slots for all to authenticated
  using (teacher_id = auth.uid() or private.is_account_admin(auth.uid()))
  with check (teacher_id = auth.uid() or private.is_account_admin(auth.uid()));

create policy "Members read bookable office hour slots"
  on public.office_hour_slots for select to authenticated
  using (
    private.is_approved(auth.uid())
    and (
      (is_open and ends_at > now())
      or exists (
        select 1 from public.office_hour_bookings b
        where b.slot_id = office_hour_slots.id
          and b.student_user_id = auth.uid()
      )
    )
  );

-- Bookings: student owns theirs; slot owner and admins see and update them.
create policy "Students manage own office hour bookings"
  on public.office_hour_bookings for select to authenticated
  using (student_user_id = auth.uid());

create policy "Students create own office hour bookings"
  on public.office_hour_bookings for insert to authenticated
  with check (student_user_id = auth.uid() and private.is_approved(auth.uid()));

create policy "Students cancel own office hour bookings"
  on public.office_hour_bookings for update to authenticated
  using (student_user_id = auth.uid())
  with check (student_user_id = auth.uid());

create policy "Slot owners manage office hour bookings"
  on public.office_hour_bookings for all to authenticated
  using (
    private.is_account_admin(auth.uid())
    or exists (
      select 1 from public.office_hour_slots s
      where s.id = office_hour_bookings.slot_id and s.teacher_id = auth.uid()
    )
  )
  with check (
    private.is_account_admin(auth.uid())
    or exists (
      select 1 from public.office_hour_slots s
      where s.id = office_hour_bookings.slot_id and s.teacher_id = auth.uid()
    )
  );

-- Booking rules the client must not be trusted with.
create or replace function public.enforce_office_hour_booking()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.office_hour_slots;
begin
  select * into s from public.office_hour_slots where id = new.slot_id;
  if s.id is null then
    raise exception 'slot_not_found';
  end if;

  if tg_op = 'INSERT' then
    if not s.is_open then
      raise exception 'slot_closed';
    end if;
    if s.starts_at <= now() then
      raise exception 'slot_in_past';
    end if;
  elsif tg_op = 'UPDATE' and new.status = 'cancelled' and old.status = 'booked' then
    if new.student_user_id = auth.uid()
       and s.teacher_id <> auth.uid()
       and not private.is_account_admin(auth.uid())
       and s.starts_at - now() < interval '2 hours' then
      raise exception 'cancellation_window_closed';
    end if;
    new.cancelled_at := coalesce(new.cancelled_at, now());
  end if;

  return new;
end;
$$;

create trigger office_hour_bookings_rules
  before insert or update on public.office_hour_bookings
  for each row execute function public.enforce_office_hour_booking();

create trigger office_hour_templates_updated_at
  before update on public.office_hour_templates
  for each row execute function public.set_updated_at();
create trigger office_hour_slots_updated_at
  before update on public.office_hour_slots
  for each row execute function public.set_updated_at();
create trigger office_hour_bookings_updated_at
  before update on public.office_hour_bookings
  for each row execute function public.set_updated_at();