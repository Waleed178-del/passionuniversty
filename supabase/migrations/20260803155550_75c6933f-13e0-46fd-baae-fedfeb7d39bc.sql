-- ============ 1. Request stage definitions ============
create table if not exists public.request_stage_definitions (
  id uuid primary key default gen_random_uuid(),
  request_type public.request_type not null,
  stage_key text not null,
  position integer not null,
  label_ar text not null,
  label_en text not null,
  approver_role public.app_role not null,
  requires_upload boolean not null default false,
  sla_days integer not null default 3,
  is_terminal boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (request_type, stage_key),
  unique (request_type, position)
);

GRANT SELECT ON public.request_stage_definitions TO authenticated;
GRANT ALL ON public.request_stage_definitions TO service_role;

ALTER TABLE public.request_stage_definitions ENABLE ROW LEVEL SECURITY;

create policy "Authenticated users can view stage definitions"
  on public.request_stage_definitions for select to authenticated using (true);

create policy "Admins manage stage definitions"
  on public.request_stage_definitions for all to authenticated
  using (private.has_role(auth.uid(), 'super_admin'))
  with check (private.has_role(auth.uid(), 'super_admin'));

create trigger request_stage_definitions_updated_at
  before update on public.request_stage_definitions
  for each row execute function public.set_updated_at();

-- ============ 2. Requests / history columns ============
alter table public.requests
  add column if not exists student_id uuid references public.students(id) on delete set null,
  add column if not exists assigned_to uuid references auth.users(id) on delete set null,
  add column if not exists due_at timestamptz;

create index if not exists requests_stage_idx on public.requests (current_stage, status);
create index if not exists requests_assigned_idx on public.requests (assigned_to);
create index if not exists requests_student_idx on public.requests (student_id);

alter table public.request_history
  add column if not exists from_stage text,
  add column if not exists to_stage text,
  add column if not exists decision text;

-- ============ 3. Seed stage chains ============
insert into public.request_stage_definitions
  (request_type, stage_key, position, label_ar, label_en, approver_role, requires_upload, sla_days, is_terminal)
values
  ('document','registrar_review',1,'مراجعة التسجيل','Registrar review','registrar',false,3,false),
  ('document','fulfilment',2,'إصدار الوثيقة','Document fulfilment','staff',true,5,false),
  ('document','collection',3,'جاهزة للاستلام','Ready for collection','student',false,14,false),
  ('document','closed',4,'مغلقة','Closed','registrar',false,1,true),

  ('grade_objection','teacher_review',1,'مراجعة عضو هيئة التدريس','Instructor review','teacher',false,5,false),
  ('grade_objection','registrar_review',2,'مراجعة التسجيل','Registrar review','registrar',false,3,false),
  ('grade_objection','decision',3,'القرار النهائي','Final decision','registrar',false,2,true),

  ('scholarship','registrar_review',1,'مراجعة التسجيل','Registrar review','registrar',false,5,false),
  ('scholarship','dean_review',2,'مراجعة العميد','Dean review','dean',false,7,false),
  ('scholarship','decision',3,'القرار النهائي','Final decision','dean',false,2,true),

  ('grievance','registrar_review',1,'مراجعة التسجيل','Registrar review','registrar',false,3,false),
  ('grievance','dean_review',2,'مراجعة العميد','Dean review','dean',false,7,false),
  ('grievance','decision',3,'القرار النهائي','Final decision','dean',false,2,true),

  ('other','registrar_review',1,'مراجعة التسجيل','Registrar review','registrar',false,5,false),
  ('other','decision',2,'القرار النهائي','Final decision','registrar',false,3,true)
on conflict (request_type, stage_key) do nothing;

-- ============ 4. Realtime ============
do $$
declare t text;
begin
  foreach t in array array['enrollments','requests','request_history','attendance_records','invoices','payment_records']
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- ============ 5. Academic scaffolding ============
insert into public.academic_terms (id, name_ar, name_en, start_date, end_date, is_active)
values
  ('11111111-1111-4111-8111-000000000001','خريف 2025','Fall 2025','2025-09-01','2026-01-15',false),
  ('11111111-1111-4111-8111-000000000002','ربيع 2026','Spring 2026','2026-02-01','2026-06-15',true)
on conflict (id) do nothing;

insert into public.buildings (id, code, name_ar, name_en, address)
values ('22222222-2222-4222-8222-000000000001','MAIN','المبنى الرئيسي','Main Building','Damascus Campus')
on conflict (id) do nothing;

insert into public.rooms (id, building_id, room_number, name_ar, capacity, kind, is_active)
values
  ('22222222-2222-4222-8222-000000000011','22222222-2222-4222-8222-000000000001','A101','قاعة A101',60,'classroom',true),
  ('22222222-2222-4222-8222-000000000012','22222222-2222-4222-8222-000000000001','A102','قاعة A102',40,'classroom',true),
  ('22222222-2222-4222-8222-000000000013','22222222-2222-4222-8222-000000000001','L201','مخبر L201',30,'lab',true)
on conflict (id) do nothing;

insert into public.courses (id, program_id, code, title_ar, title_en, description_en, credits)
values
  ('33333333-3333-4333-8333-000000000001','a1888d80-94d3-49af-880a-4cd70e2144fe','CS101','مقدمة في البرمجة','Introduction to Programming','Fundamentals of programming with Python.',3),
  ('33333333-3333-4333-8333-000000000002','a1888d80-94d3-49af-880a-4cd70e2144fe','CS102','هياكل البيانات','Data Structures','Lists, trees, graphs and complexity analysis.',3),
  ('33333333-3333-4333-8333-000000000003','a1888d80-94d3-49af-880a-4cd70e2144fe','CS201','قواعد البيانات','Database Systems','Relational modelling, SQL and transactions.',3),
  ('33333333-3333-4333-8333-000000000004','a1888d80-94d3-49af-880a-4cd70e2144fe','CS202','شبكات الحاسوب','Computer Networks','Layered network architecture and protocols.',3),
  ('33333333-3333-4333-8333-000000000005','a1888d80-94d3-49af-880a-4cd70e2144fe','CS210','نظم التشغيل','Operating Systems','Processes, memory and file systems.',4),
  ('33333333-3333-4333-8333-000000000006','a1888d80-94d3-49af-880a-4cd70e2144fe','CS301','هندسة البرمجيات','Software Engineering','Requirements, design and testing practice.',3),
  ('33333333-3333-4333-8333-000000000007','81f05d73-c728-4faa-bf6a-bc8e5eca98ef','DS101','مبادئ علم البيانات','Foundations of Data Science','Data wrangling, statistics and visualisation.',3),
  ('33333333-3333-4333-8333-000000000008','81f05d73-c728-4faa-bf6a-bc8e5eca98ef','DS201','تعلم الآلة','Machine Learning','Supervised and unsupervised learning.',4),
  ('33333333-3333-4333-8333-000000000009','9044bd98-eb64-461a-9117-49e6337cbffd','SEC101','أساسيات الأمن السيبراني','Cybersecurity Essentials','Threat models, cryptography basics.',3),
  ('33333333-3333-4333-8333-00000000000a','08639165-3a1d-4453-bbf6-8969f88fbbd0','AI101','مقدمة في الذكاء الصنعي','Introduction to Artificial Intelligence','Search, reasoning and agents.',3)
on conflict (id) do nothing;

-- grade categories: 30 coursework / 30 midterm / 40 final
insert into public.course_grade_categories (course_id, name_ar, name_en, weight, position)
select c.id, v.ar, v.en, v.w, v.p
from public.courses c
cross join (values
  ('أعمال الفصل','Coursework',30::numeric,1),
  ('امتحان نصفي','Midterm',30::numeric,2),
  ('امتحان نهائي','Final Exam',40::numeric,3)
) as v(ar,en,w,p)
where c.id::text like '33333333-3333-4333-8333-%'
  and not exists (select 1 from public.course_grade_categories g where g.course_id = c.id);

-- offerings for both terms
insert into public.course_offerings (course_id, term_id, section_number, capacity, enrolled_count, enrollment_status, per_credit_amount, attendance_threshold_rate)
select c.id, t.id, '01', 60, 0, case when t.is_active then 'open' else 'closed' end::public.offering_enrollment_status, 75000, 0.25
from public.courses c
cross join public.academic_terms t
where c.id::text like '33333333-3333-4333-8333-%'
  and t.id::text like '11111111-1111-4111-8111-%'
  and not exists (
    select 1 from public.course_offerings o
    where o.course_id = c.id and o.term_id = t.id and o.section_number = '01'
  );

insert into public.fee_schedules (term_id, program_id, category, description_ar, per_credit_amount, flat_amount, currency, is_active)
values
  ('11111111-1111-4111-8111-000000000002', null, 'tuition','رسوم الساعة المعتمدة', 75000, null, 'SYP', true),
  ('11111111-1111-4111-8111-000000000002', null, 'registration','رسوم التسجيل', null, 150000, 'SYP', true),
  ('11111111-1111-4111-8111-000000000002', null, 'technology','رسوم تقنية', null, 100000, 'SYP', true),
  ('11111111-1111-4111-8111-000000000002', null, 'library','رسوم المكتبة', null, 50000, 'SYP', true)
on conflict do nothing;