-- ============ helper predicates (private schema, mirrors private.has_role) ============
create or replace function private.is_grader(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select private.has_role(_user_id, 'teacher'::app_role)
      or private.has_role(_user_id, 'staff'::app_role)
      or private.has_role(_user_id, 'super_admin'::app_role);
$$;

create or replace function private.is_registrar(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select private.has_role(_user_id, 'staff'::app_role)
      or private.has_role(_user_id, 'super_admin'::app_role);
$$;

-- attempt ownership, used by the child tables so students only reach their own rows
create or replace function private.owns_attempt(_user_id uuid, _attempt_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.exam_attempts a
    join public.students s on s.id = a.student_id
    where a.id = _attempt_id and s.user_id = _user_id
  );
$$;

-- ============ exams: proctoring + category + release ============
alter table public.exams
  add column if not exists require_fullscreen boolean not null default true,
  add column if not exists enforce_lock boolean not null default true,
  add column if not exists violation_threshold integer not null default 3,
  add column if not exists shuffle_questions boolean not null default false,
  add column if not exists category_id uuid,
  add column if not exists grades_released boolean not null default false;

alter table public.exams
  add constraint exams_violation_threshold_range check (violation_threshold between 1 and 20);

-- ============ exam_attempts: lock bookkeeping ============
alter table public.exam_attempts
  add column if not exists violation_count integer not null default 0,
  add column if not exists locked_reason text,
  add column if not exists locked_at timestamptz,
  add column if not exists voided boolean not null default false,
  add column if not exists void_reason text,
  add column if not exists graded_at timestamptz;

-- ============ exam_violations ============
create table public.exam_violations (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.exam_attempts(id) on delete cascade,
  kind text not null,
  severity text not null default 'warning',
  detail jsonb,
  created_at timestamptz not null default now(),
  constraint exam_violations_severity_check check (severity in ('warning', 'violation')),
  constraint exam_violations_kind_check check (kind in (
    'fullscreen_exit', 'tab_blur', 'visibility_hidden', 'copy', 'paste', 'cut',
    'context_menu', 'devtools', 'print', 'other'
  ))
);
create index exam_violations_attempt_idx on public.exam_violations(attempt_id, created_at);

grant select on public.exam_violations to authenticated;
grant all on public.exam_violations to service_role;
alter table public.exam_violations enable row level security;

-- writes happen server-side only (violation counting must not be client-controlled)
create policy "Students read own violations" on public.exam_violations
  for select to authenticated using (private.owns_attempt(auth.uid(), attempt_id));
create policy "Graders read violations" on public.exam_violations
  for select to authenticated using (private.is_grader(auth.uid()));

-- ============ exam_sections ============
create table public.exam_sections (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams(id) on delete cascade,
  title_ar text not null,
  title_en text,
  position integer not null default 0,
  -- null draw_count = use the questions explicitly attached to this section
  draw_count integer,
  difficulty question_difficulty,
  points_per_question numeric,
  shuffle boolean not null default false,
  created_at timestamptz not null default now(),
  constraint exam_sections_draw_count_positive check (draw_count is null or draw_count > 0),
  constraint exam_sections_points_positive check (points_per_question is null or points_per_question > 0)
);
create index exam_sections_exam_idx on public.exam_sections(exam_id, position);

grant select on public.exam_sections to authenticated;
grant insert, update, delete on public.exam_sections to authenticated;
grant all on public.exam_sections to service_role;
alter table public.exam_sections enable row level security;

create policy "Read exam sections" on public.exam_sections
  for select to authenticated using (true);
create policy "Graders manage exam sections" on public.exam_sections
  for all to authenticated
  using (private.is_grader(auth.uid()))
  with check (private.is_grader(auth.uid()));

alter table public.exam_questions add column if not exists section_id uuid references public.exam_sections(id) on delete set null;

-- ============ exam_attempt_questions (frozen paper) ============
create table public.exam_attempt_questions (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.exam_attempts(id) on delete cascade,
  question_id uuid not null references public.question_bank(id) on delete restrict,
  section_id uuid references public.exam_sections(id) on delete set null,
  position integer not null default 0,
  points numeric not null default 1,
  created_at timestamptz not null default now(),
  unique (attempt_id, question_id)
);
create index exam_attempt_questions_attempt_idx on public.exam_attempt_questions(attempt_id, position);

grant select on public.exam_attempt_questions to authenticated;
grant all on public.exam_attempt_questions to service_role;
alter table public.exam_attempt_questions enable row level security;

-- materialized server-side so a student cannot choose their own questions
create policy "Students read own paper" on public.exam_attempt_questions
  for select to authenticated using (private.owns_attempt(auth.uid(), attempt_id));
create policy "Graders read papers" on public.exam_attempt_questions
  for select to authenticated using (private.is_grader(auth.uid()));

-- ============ exam_answer_grades (per-question score) ============
create table public.exam_answer_grades (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.exam_attempts(id) on delete cascade,
  question_id uuid not null references public.question_bank(id) on delete cascade,
  score numeric,
  max_score numeric not null default 1,
  is_auto boolean not null default false,
  comment text,
  graded_by uuid,
  graded_at timestamptz,
  released boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (attempt_id, question_id),
  constraint exam_answer_grades_score_range check (score is null or (score >= 0 and score <= max_score))
);
create index exam_answer_grades_attempt_idx on public.exam_answer_grades(attempt_id);
create index exam_answer_grades_pending_idx on public.exam_answer_grades(graded_at) where graded_at is null;

grant select on public.exam_answer_grades to authenticated;
grant all on public.exam_answer_grades to service_role;
alter table public.exam_answer_grades enable row level security;

-- students only ever see a grade the instructor released
create policy "Students read own released grades" on public.exam_answer_grades
  for select to authenticated
  using (released and private.owns_attempt(auth.uid(), attempt_id));
create policy "Graders read all answer grades" on public.exam_answer_grades
  for select to authenticated using (private.is_grader(auth.uid()));

create trigger exam_answer_grades_updated_at
  before update on public.exam_answer_grades
  for each row execute function public.set_updated_at();

-- ============ course_grade_categories ============
create table public.course_grade_categories (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  name_ar text not null,
  name_en text,
  weight numeric not null,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint course_grade_categories_weight_range check (weight > 0 and weight <= 100)
);
create index course_grade_categories_course_idx on public.course_grade_categories(course_id, position);

grant select on public.course_grade_categories to authenticated;
grant insert, update, delete on public.course_grade_categories to authenticated;
grant all on public.course_grade_categories to service_role;
alter table public.course_grade_categories enable row level security;

create policy "Read grade categories" on public.course_grade_categories
  for select to authenticated using (true);
create policy "Graders manage grade categories" on public.course_grade_categories
  for all to authenticated
  using (private.is_grader(auth.uid()))
  with check (private.is_grader(auth.uid()));

create trigger course_grade_categories_updated_at
  before update on public.course_grade_categories
  for each row execute function public.set_updated_at();

-- weights must never exceed 100% for a course (trigger, not CHECK: cross-row rule)
create or replace function public.enforce_category_weight_total()
returns trigger language plpgsql set search_path = public as $$
declare
  target uuid := coalesce(new.course_id, old.course_id);
  total numeric;
begin
  select coalesce(sum(weight), 0) into total
  from public.course_grade_categories
  where course_id = target;

  if total > 100.0001 then
    raise exception 'Category weights for this course total %, which exceeds 100', total;
  end if;
  return null;
end;
$$;

create constraint trigger course_grade_categories_weight_total
  after insert or update or delete on public.course_grade_categories
  deferrable initially deferred
  for each row execute function public.enforce_category_weight_total();

alter table public.exams
  add constraint exams_category_fk foreign key (category_id)
  references public.course_grade_categories(id) on delete set null;

-- ============ assignments: category + release ============
alter table public.assignments
  add column if not exists category_id uuid references public.course_grade_categories(id) on delete set null,
  add column if not exists grades_released boolean not null default false;

-- ============ enrollments: special codes, computed total, final release ============
alter table public.enrollments
  add column if not exists grade_code text,
  add column if not exists computed_total numeric,
  add column if not exists computed_at timestamptz,
  add column if not exists final_released boolean not null default false;

alter table public.enrollments
  add constraint enrollments_grade_code_check check (grade_code is null or grade_code in ('I', 'P', 'NC', 'AU'));