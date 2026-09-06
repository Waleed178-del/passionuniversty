-- 1. Operations alert acknowledgement + escalation state
alter table public.alert_state
  add column if not exists acknowledged_at timestamptz,
  add column if not exists acknowledged_by uuid,
  add column if not exists escalated_at timestamptz;

-- 2. Scheduler / holds officer helpers
create or replace function private.is_holds_officer(_uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select private.has_role(_uid, 'super_admin'::app_role)
      or private.has_role(_uid, 'admin'::app_role)
      or private.has_role(_uid, 'registrar'::app_role)
      or private.has_role(_uid, 'staff'::app_role);
$$;
revoke all on function private.is_holds_officer(uuid) from public, anon;
grant execute on function private.is_holds_officer(uuid) to authenticated;

create or replace function private.is_schedule_officer(_uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select private.has_role(_uid, 'super_admin'::app_role)
      or private.has_role(_uid, 'admin'::app_role)
      or private.has_role(_uid, 'registrar'::app_role)
      or private.has_role(_uid, 'staff'::app_role)
      or private.has_role(_uid, 'department_head'::app_role)
      or private.has_role(_uid, 'dean'::app_role);
$$;
revoke all on function private.is_schedule_officer(uuid) from public, anon;
grant execute on function private.is_schedule_officer(uuid) to authenticated;

-- 3. Legal holds: a documented reason a record may not be erased
create table if not exists public.legal_holds (
  id uuid primary key default gen_random_uuid(),
  subject_user_id uuid not null,
  kind text not null check (kind in (
    'legal_hold','audit','complaint','litigation','regulatory','accreditation','statutory_reporting'
  )),
  reason text not null,
  reference text,
  placed_by uuid,
  released_at timestamptz,
  released_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

grant select, insert, update on public.legal_holds to authenticated;
grant all on public.legal_holds to service_role;

alter table public.legal_holds enable row level security;

create policy "Holds officers read holds"
on public.legal_holds for select to authenticated
using (private.is_holds_officer(auth.uid()));

create policy "Holds officers place holds"
on public.legal_holds for insert to authenticated
with check (private.is_holds_officer(auth.uid()));

create policy "Holds officers release holds"
on public.legal_holds for update to authenticated
using (private.is_holds_officer(auth.uid()))
with check (private.is_holds_officer(auth.uid()));

create index if not exists legal_holds_subject_open_idx
  on public.legal_holds (subject_user_id) where released_at is null;

create trigger legal_holds_set_updated_at
before update on public.legal_holds
for each row execute function public.set_updated_at();

-- 4. Leave -> timetable resolution tasks (manual phase)
create table if not exists public.leave_schedule_tasks (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests(id) on delete cascade,
  session_id uuid not null references public.class_sessions(id) on delete cascade,
  offering_id uuid references public.course_offerings(id) on delete set null,
  course_id uuid references public.courses(id) on delete set null,
  instructor_id uuid not null,
  status text not null default 'pending' check (status in ('pending','reassigned','cancelled')),
  substitute_instructor_id uuid,
  note text,
  resolved_by uuid,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (request_id, session_id)
);

grant select, insert, update on public.leave_schedule_tasks to authenticated;
grant all on public.leave_schedule_tasks to service_role;

alter table public.leave_schedule_tasks enable row level security;

create policy "Schedulers read leave tasks"
on public.leave_schedule_tasks for select to authenticated
using (private.is_schedule_officer(auth.uid()) or instructor_id = auth.uid());

create policy "Schedulers open leave tasks"
on public.leave_schedule_tasks for insert to authenticated
with check (private.is_schedule_officer(auth.uid()));

create policy "Schedulers resolve leave tasks"
on public.leave_schedule_tasks for update to authenticated
using (private.is_schedule_officer(auth.uid()))
with check (private.is_schedule_officer(auth.uid()));

create index if not exists leave_schedule_tasks_request_idx
  on public.leave_schedule_tasks (request_id, status);

create trigger leave_schedule_tasks_set_updated_at
before update on public.leave_schedule_tasks
for each row execute function public.set_updated_at();