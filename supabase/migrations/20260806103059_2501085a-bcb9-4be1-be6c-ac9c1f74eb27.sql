create or replace function private.is_enrolled_in_course(_user_id uuid, _course_id uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select exists (
    select 1
    from public.enrollments e
    join public.students s on s.id = e.student_id
    where s.user_id = _user_id and e.course_id = _course_id
  );
$$;

drop policy if exists "Read grade categories" on public.course_grade_categories;
create policy "Read grade categories"
on public.course_grade_categories
for select
to authenticated
using (
  private.is_grader(auth.uid())
  or private.is_instructor_of_course(auth.uid(), course_id)
  or private.is_enrolled_in_course(auth.uid(), course_id)
);

drop policy if exists "Read exam sections" on public.exam_sections;
create policy "Read exam sections"
on public.exam_sections
for select
to authenticated
using (
  private.is_grader(auth.uid())
  or exists (
    select 1 from public.exams x
    where x.id = exam_sections.exam_id
      and (
        private.is_instructor_of_course(auth.uid(), x.course_id)
        or private.is_enrolled_in_course(auth.uid(), x.course_id)
      )
  )
);

drop policy if exists "payment_providers readable by authenticated" on public.payment_providers;
create policy "payment_providers readable by finance staff"
on public.payment_providers
for select
to authenticated
using (private.is_finance_staff(auth.uid()));