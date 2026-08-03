-- =========================================================
-- Phase 3: missing data domains (schema only)
-- =========================================================

-- ---------- enums ----------
create type public.invoice_status as enum ('draft','issued','sent','partial','paid','overdue','cancelled');
create type public.fee_category as enum ('tuition','lab','library','technology','exam','housing','registration','waiver','scholarship','discount','other');
create type public.payment_status as enum ('pending','confirmed','failed','refunded','cancelled');
create type public.attendance_status as enum ('present','absent','late','excused');
create type public.offering_enrollment_status as enum ('draft','open','closed','waitlist','cancelled');
create type public.requirement_category as enum ('core','major','elective','general','capstone');
create type public.study_plan_course_status as enum ('planned','enrolled','completed','dropped','failed');
create type public.prerequisite_logic as enum ('all','any');
create type public.session_type as enum ('lecture','lab','seminar','tutorial','exam');
create type public.room_kind as enum ('classroom','lab','auditorium','studio','office','online');

-- ---------- helper: finance/registrar predicate ----------
create or replace function public.is_registrar(_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select private.has_role(_user_id, 'staff'::public.app_role)
      or private.has_role(_user_id, 'super_admin'::public.app_role)
$$;

create or replace function public.is_instructor_of_course(_user_id uuid, _course_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.course_instructors ci
    where ci.course_id = _course_id and ci.teacher_id = _user_id
  )
$$;

create or replace function public.owns_student_row(_user_id uuid, _student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.students s
    where s.id = _student_id and s.user_id = _user_id
  )
$$;

-- =========================================================
-- CURRICULUM
-- =========================================================

create table public.program_requirements (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.programs(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  category public.requirement_category not null default 'core',
  is_required boolean not null default true,
  credits_toward_degree integer not null default 0,
  recommended_term_number integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (program_id, course_id)
);
grant select on public.program_requirements to authenticated, anon;
grant insert, update, delete on public.program_requirements to authenticated;
grant all on public.program_requirements to service_role;
alter table public.program_requirements enable row level security;
create policy "program_requirements readable" on public.program_requirements for select using (true);
create policy "program_requirements managed by registrar" on public.program_requirements for all to authenticated
  using (public.is_registrar(auth.uid())) with check (public.is_registrar(auth.uid()));

-- prerequisite groups: (A and B) or C  ->  two groups on the same course, each with items
create table public.prerequisite_groups (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  label text,
  logic public.prerequisite_logic not null default 'all',
  position integer not null default 0,
  min_credits_completed integer,
  min_standing_term integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select on public.prerequisite_groups to authenticated, anon;
grant insert, update, delete on public.prerequisite_groups to authenticated;
grant all on public.prerequisite_groups to service_role;
alter table public.prerequisite_groups enable row level security;
create policy "prerequisite_groups readable" on public.prerequisite_groups for select using (true);
create policy "prerequisite_groups managed by registrar" on public.prerequisite_groups for all to authenticated
  using (public.is_registrar(auth.uid())) with check (public.is_registrar(auth.uid()));

create table public.prerequisite_group_items (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.prerequisite_groups(id) on delete cascade,
  prerequisite_course_id uuid not null references public.courses(id) on delete cascade,
  min_grade_letter text,
  is_corequisite boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (group_id, prerequisite_course_id)
);
grant select on public.prerequisite_group_items to authenticated, anon;
grant insert, update, delete on public.prerequisite_group_items to authenticated;
grant all on public.prerequisite_group_items to service_role;
alter table public.prerequisite_group_items enable row level security;
create policy "prerequisite_group_items readable" on public.prerequisite_group_items for select using (true);
create policy "prerequisite_group_items managed by registrar" on public.prerequisite_group_items for all to authenticated
  using (public.is_registrar(auth.uid())) with check (public.is_registrar(auth.uid()));

-- =========================================================
-- ROOMS
-- =========================================================

create table public.buildings (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name_ar text not null,
  name_en text,
  address text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select on public.buildings to authenticated, anon;
grant insert, update, delete on public.buildings to authenticated;
grant all on public.buildings to service_role;
alter table public.buildings enable row level security;
create policy "buildings readable" on public.buildings for select using (true);
create policy "buildings managed by registrar" on public.buildings for all to authenticated
  using (public.is_registrar(auth.uid())) with check (public.is_registrar(auth.uid()));

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  building_id uuid references public.buildings(id) on delete set null,
  room_number text not null,
  name_ar text,
  capacity integer not null default 0,
  kind public.room_kind not null default 'classroom',
  equipment jsonb not null default '[]'::jsonb,
  is_active boolean not null default true,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (building_id, room_number)
);
grant select on public.rooms to authenticated, anon;
grant insert, update, delete on public.rooms to authenticated;
grant all on public.rooms to service_role;
alter table public.rooms enable row level security;
create policy "rooms readable" on public.rooms for select using (true);
create policy "rooms managed by registrar" on public.rooms for all to authenticated
  using (public.is_registrar(auth.uid())) with check (public.is_registrar(auth.uid()));

-- =========================================================
-- COURSE OFFERINGS (bridges curriculum, timetable, attendance)
-- =========================================================

create table public.course_offerings (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  term_id uuid not null references public.academic_terms(id) on delete cascade,
  section_number text not null default '01',
  capacity integer not null default 30,
  enrolled_count integer not null default 0,
  enrollment_status public.offering_enrollment_status not null default 'draft',
  per_credit_amount numeric(12,2),
  attendance_threshold_rate numeric(5,2) not null default 25.00,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (course_id, term_id, section_number)
);
grant select on public.course_offerings to authenticated, anon;
grant insert, update, delete on public.course_offerings to authenticated;
grant all on public.course_offerings to service_role;
alter table public.course_offerings enable row level security;
create policy "course_offerings readable when not draft" on public.course_offerings for select
  using (enrollment_status <> 'draft' or public.is_registrar(auth.uid()) or public.is_instructor_of_course(auth.uid(), course_id));
create policy "course_offerings managed by registrar" on public.course_offerings for all to authenticated
  using (public.is_registrar(auth.uid())) with check (public.is_registrar(auth.uid()));

create table public.instructor_assignments (
  id uuid primary key default gen_random_uuid(),
  offering_id uuid not null references public.course_offerings(id) on delete cascade,
  instructor_id uuid not null references auth.users(id) on delete cascade,
  is_primary boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (offering_id, instructor_id)
);
grant select, insert, update, delete on public.instructor_assignments to authenticated;
grant all on public.instructor_assignments to service_role;
alter table public.instructor_assignments enable row level security;
create policy "instructor_assignments visible to staff and self" on public.instructor_assignments for select to authenticated
  using (public.is_registrar(auth.uid()) or instructor_id = auth.uid());
create policy "instructor_assignments managed by registrar" on public.instructor_assignments for all to authenticated
  using (public.is_registrar(auth.uid())) with check (public.is_registrar(auth.uid()));

create table public.room_schedules (
  id uuid primary key default gen_random_uuid(),
  room_id uuid references public.rooms(id) on delete set null,
  offering_id uuid not null references public.course_offerings(id) on delete cascade,
  day_of_week smallint not null,
  start_time time not null,
  end_time time not null,
  weeks_start integer not null default 1,
  weeks_end integer not null default 16,
  session_type public.session_type not null default 'lecture',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint room_schedules_day_range check (day_of_week between 1 and 7),
  constraint room_schedules_time_order check (end_time > start_time),
  constraint room_schedules_week_order check (weeks_end >= weeks_start)
);
grant select on public.room_schedules to authenticated, anon;
grant insert, update, delete on public.room_schedules to authenticated;
grant all on public.room_schedules to service_role;
alter table public.room_schedules enable row level security;
create policy "room_schedules readable" on public.room_schedules for select using (true);
create policy "room_schedules managed by registrar" on public.room_schedules for all to authenticated
  using (public.is_registrar(auth.uid())) with check (public.is_registrar(auth.uid()));
create index room_schedules_room_slot_idx on public.room_schedules (room_id, day_of_week, start_time);
create index room_schedules_offering_idx on public.room_schedules (offering_id);

-- =========================================================
-- STUDY PLANS
-- =========================================================

create table public.study_plans (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  program_id uuid not null references public.programs(id) on delete cascade,
  is_active boolean not null default true,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.study_plans to authenticated;
grant all on public.study_plans to service_role;
alter table public.study_plans enable row level security;
create policy "study_plans visible to owner and staff" on public.study_plans for select to authenticated
  using (public.is_registrar(auth.uid()) or public.owns_student_row(auth.uid(), student_id));
create policy "study_plans managed by registrar" on public.study_plans for all to authenticated
  using (public.is_registrar(auth.uid())) with check (public.is_registrar(auth.uid()));

create table public.study_plan_courses (
  id uuid primary key default gen_random_uuid(),
  study_plan_id uuid not null references public.study_plans(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  term_id uuid references public.academic_terms(id) on delete set null,
  status public.study_plan_course_status not null default 'planned',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (study_plan_id, course_id, term_id)
);
grant select, insert, update, delete on public.study_plan_courses to authenticated;
grant all on public.study_plan_courses to service_role;
alter table public.study_plan_courses enable row level security;
create policy "study_plan_courses visible to owner and staff" on public.study_plan_courses for select to authenticated
  using (
    public.is_registrar(auth.uid())
    or exists (
      select 1 from public.study_plans sp
      where sp.id = study_plan_id and public.owns_student_row(auth.uid(), sp.student_id)
    )
  );
create policy "study_plan_courses managed by registrar" on public.study_plan_courses for all to authenticated
  using (public.is_registrar(auth.uid())) with check (public.is_registrar(auth.uid()));

-- =========================================================
-- ATTENDANCE
-- =========================================================

create table public.class_sessions (
  id uuid primary key default gen_random_uuid(),
  offering_id uuid not null references public.course_offerings(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  room_id uuid references public.rooms(id) on delete set null,
  instructor_id uuid references auth.users(id) on delete set null,
  scheduled_date date not null,
  start_time time not null,
  end_time time not null,
  session_type public.session_type not null default 'lecture',
  is_cancelled boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint class_sessions_time_order check (end_time > start_time)
);
grant select, insert, update, delete on public.class_sessions to authenticated;
grant all on public.class_sessions to service_role;
alter table public.class_sessions enable row level security;
create policy "class_sessions visible to course audience" on public.class_sessions for select to authenticated
  using (
    public.is_registrar(auth.uid())
    or public.is_instructor_of_course(auth.uid(), course_id)
    or exists (
      select 1 from public.enrollments e
      join public.students s on s.id = e.student_id
      where e.course_id = class_sessions.course_id and s.user_id = auth.uid()
    )
  );
create policy "class_sessions managed by staff and instructors" on public.class_sessions for all to authenticated
  using (public.is_registrar(auth.uid()) or public.is_instructor_of_course(auth.uid(), course_id))
  with check (public.is_registrar(auth.uid()) or public.is_instructor_of_course(auth.uid(), course_id));
create index class_sessions_offering_date_idx on public.class_sessions (offering_id, scheduled_date);

create table public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.class_sessions(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  status public.attendance_status not null default 'present',
  reason text,
  notes text,
  marked_by uuid references auth.users(id) on delete set null,
  marked_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (session_id, student_id)
);
grant select, insert, update, delete on public.attendance_records to authenticated;
grant all on public.attendance_records to service_role;
alter table public.attendance_records enable row level security;
create policy "attendance_records visible to owner staff instructor" on public.attendance_records for select to authenticated
  using (
    public.is_registrar(auth.uid())
    or public.owns_student_row(auth.uid(), student_id)
    or exists (
      select 1 from public.class_sessions cs
      where cs.id = session_id and public.is_instructor_of_course(auth.uid(), cs.course_id)
    )
  );
create policy "attendance_records managed by staff and instructors" on public.attendance_records for all to authenticated
  using (
    public.is_registrar(auth.uid())
    or exists (
      select 1 from public.class_sessions cs
      where cs.id = session_id and public.is_instructor_of_course(auth.uid(), cs.course_id)
    )
  )
  with check (
    public.is_registrar(auth.uid())
    or exists (
      select 1 from public.class_sessions cs
      where cs.id = session_id and public.is_instructor_of_course(auth.uid(), cs.course_id)
    )
  );
create index attendance_records_student_idx on public.attendance_records (student_id);

create table public.course_attendance_summary (
  id uuid primary key default gen_random_uuid(),
  offering_id uuid not null references public.course_offerings(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  total_sessions integer not null default 0,
  attended integer not null default 0,
  absences integer not null default 0,
  late_count integer not null default 0,
  excused_count integer not null default 0,
  absence_rate numeric(5,2) not null default 0,
  meets_threshold boolean not null default true,
  computed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (offering_id, student_id)
);
grant select on public.course_attendance_summary to authenticated;
grant all on public.course_attendance_summary to service_role;
alter table public.course_attendance_summary enable row level security;
create policy "attendance_summary visible to owner staff instructor" on public.course_attendance_summary for select to authenticated
  using (
    public.is_registrar(auth.uid())
    or public.owns_student_row(auth.uid(), student_id)
    or public.is_instructor_of_course(auth.uid(), course_id)
  );
create policy "attendance_summary managed by registrar" on public.course_attendance_summary for all to authenticated
  using (public.is_registrar(auth.uid())) with check (public.is_registrar(auth.uid()));

-- =========================================================
-- FEES & BILLING
-- =========================================================

create table public.payment_providers (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name_ar text not null,
  name_en text not null,
  is_active boolean not null default false,
  supports_webhook boolean not null default true,
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select on public.payment_providers to authenticated;
grant all on public.payment_providers to service_role;
alter table public.payment_providers enable row level security;
create policy "payment_providers readable by authenticated" on public.payment_providers for select to authenticated using (true);
create policy "payment_providers managed by registrar" on public.payment_providers for all to authenticated
  using (public.is_registrar(auth.uid())) with check (public.is_registrar(auth.uid()));

insert into public.payment_providers (code, name_ar, name_en, is_active, config) values
  ('syriatel_cash','سيرياتيل كاش','Syriatel Cash', false, '{"currency":"SYP","flow":"redirect"}'::jsonb),
  ('sham_cash','شام كاش','Sham Cash', false, '{"currency":"SYP","flow":"redirect"}'::jsonb),
  ('bank_transfer','حوالة مصرفية','Bank transfer', true, '{"currency":"SYP","flow":"manual"}'::jsonb),
  ('cash','نقداً','Cash at the bursar', true, '{"currency":"SYP","flow":"manual"}'::jsonb);

create table public.fee_schedules (
  id uuid primary key default gen_random_uuid(),
  program_id uuid references public.programs(id) on delete cascade,
  term_id uuid not null references public.academic_terms(id) on delete cascade,
  category public.fee_category not null default 'tuition',
  description_ar text not null,
  per_credit_amount numeric(12,2),
  flat_amount numeric(12,2),
  currency text not null default 'SYP',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select on public.fee_schedules to authenticated;
grant insert, update, delete on public.fee_schedules to authenticated;
grant all on public.fee_schedules to service_role;
alter table public.fee_schedules enable row level security;
create policy "fee_schedules readable by authenticated" on public.fee_schedules for select to authenticated using (true);
create policy "fee_schedules managed by registrar" on public.fee_schedules for all to authenticated
  using (public.is_registrar(auth.uid())) with check (public.is_registrar(auth.uid()));

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text not null unique,
  student_id uuid not null references public.students(id) on delete cascade,
  term_id uuid references public.academic_terms(id) on delete set null,
  status public.invoice_status not null default 'draft',
  currency text not null default 'SYP',
  subtotal_amount numeric(12,2) not null default 0,
  discount_amount numeric(12,2) not null default 0,
  total_amount numeric(12,2) not null default 0,
  paid_amount numeric(12,2) not null default 0,
  issued_at timestamptz,
  due_at timestamptz,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select on public.invoices to authenticated;
grant insert, update, delete on public.invoices to authenticated;
grant all on public.invoices to service_role;
alter table public.invoices enable row level security;
create policy "invoices visible to owner and staff" on public.invoices for select to authenticated
  using (public.is_registrar(auth.uid()) or (status <> 'draft' and public.owns_student_row(auth.uid(), student_id)));
create policy "invoices managed by registrar" on public.invoices for all to authenticated
  using (public.is_registrar(auth.uid())) with check (public.is_registrar(auth.uid()));
create index invoices_student_term_idx on public.invoices (student_id, term_id);

create table public.invoice_line_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  category public.fee_category not null default 'tuition',
  description_ar text not null,
  description_en text,
  course_id uuid references public.courses(id) on delete set null,
  credit_hours integer,
  quantity numeric(10,2) not null default 1,
  unit_amount numeric(12,2) not null default 0,
  amount numeric(12,2) not null default 0,
  is_credit boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select on public.invoice_line_items to authenticated;
grant insert, update, delete on public.invoice_line_items to authenticated;
grant all on public.invoice_line_items to service_role;
alter table public.invoice_line_items enable row level security;
create policy "invoice_line_items follow invoice visibility" on public.invoice_line_items for select to authenticated
  using (
    public.is_registrar(auth.uid())
    or exists (
      select 1 from public.invoices i
      where i.id = invoice_id and i.status <> 'draft' and public.owns_student_row(auth.uid(), i.student_id)
    )
  );
create policy "invoice_line_items managed by registrar" on public.invoice_line_items for all to authenticated
  using (public.is_registrar(auth.uid())) with check (public.is_registrar(auth.uid()));
create index invoice_line_items_invoice_idx on public.invoice_line_items (invoice_id);

create table public.payment_records (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid references public.invoices(id) on delete set null,
  student_id uuid not null references public.students(id) on delete cascade,
  amount numeric(12,2) not null,
  currency text not null default 'SYP',
  payment_method text not null,
  status public.payment_status not null default 'pending',
  provider_transaction_id text,
  provider_session_id text,
  provider_metadata jsonb not null default '{}'::jsonb,
  payment_date timestamptz,
  confirmed_at timestamptz,
  confirmed_by uuid references auth.users(id) on delete set null,
  failure_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (payment_method, provider_transaction_id)
);
grant select on public.payment_records to authenticated;
grant all on public.payment_records to service_role;
alter table public.payment_records enable row level security;
create policy "payment_records visible to owner and staff" on public.payment_records for select to authenticated
  using (public.is_registrar(auth.uid()) or public.owns_student_row(auth.uid(), student_id));
create policy "payment_records managed by registrar" on public.payment_records for all to authenticated
  using (public.is_registrar(auth.uid())) with check (public.is_registrar(auth.uid()));
create index payment_records_invoice_idx on public.payment_records (invoice_id);

create table public.receipts (
  id uuid primary key default gen_random_uuid(),
  receipt_number text not null unique,
  payment_record_id uuid not null references public.payment_records(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  amount numeric(12,2) not null,
  currency text not null default 'SYP',
  balance_after numeric(12,2) not null default 0,
  file_path text,
  generated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select on public.receipts to authenticated;
grant all on public.receipts to service_role;
alter table public.receipts enable row level security;
create policy "receipts visible to owner and staff" on public.receipts for select to authenticated
  using (public.is_registrar(auth.uid()) or public.owns_student_row(auth.uid(), student_id));
create policy "receipts managed by registrar" on public.receipts for all to authenticated
  using (public.is_registrar(auth.uid())) with check (public.is_registrar(auth.uid()));

create table public.student_balances (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade unique,
  currency text not null default 'SYP',
  outstanding_balance numeric(12,2) not null default 0,
  paid_amount numeric(12,2) not null default 0,
  credit_amount numeric(12,2) not null default 0,
  last_computed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select on public.student_balances to authenticated;
grant all on public.student_balances to service_role;
alter table public.student_balances enable row level security;
create policy "student_balances visible to owner and staff" on public.student_balances for select to authenticated
  using (public.is_registrar(auth.uid()) or public.owns_student_row(auth.uid(), student_id));
create policy "student_balances managed by registrar" on public.student_balances for all to authenticated
  using (public.is_registrar(auth.uid())) with check (public.is_registrar(auth.uid()));

-- ---------- updated_at triggers ----------
do $$
declare tbl text;
begin
  foreach tbl in array array[
    'program_requirements','prerequisite_groups','prerequisite_group_items','buildings','rooms',
    'course_offerings','instructor_assignments','room_schedules','study_plans','study_plan_courses',
    'class_sessions','attendance_records','course_attendance_summary','payment_providers','fee_schedules',
    'invoices','invoice_line_items','payment_records','receipts','student_balances'
  ]
  loop
    execute format(
      'create trigger set_updated_at_%1$s before update on public.%1$s for each row execute function public.set_updated_at()',
      tbl
    );
  end loop;
end $$;