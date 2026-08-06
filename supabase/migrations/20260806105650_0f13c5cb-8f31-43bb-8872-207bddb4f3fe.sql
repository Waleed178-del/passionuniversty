-- 1. Course-scoped grader helpers
create or replace function private.can_grade_course(_user_id uuid, _course_id uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select private.has_role(_user_id, 'staff'::public.app_role)
      or private.has_role(_user_id, 'super_admin'::public.app_role)
      or (_course_id is not null and private.is_instructor_of_course(_user_id, _course_id));
$$;

create or replace function private.can_grade_attempt(_user_id uuid, _attempt_id uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1
    from public.exam_attempts a
    join public.exams e on e.id = a.exam_id
    where a.id = _attempt_id
      and private.can_grade_course(_user_id, e.course_id)
  );
$$;

revoke all on function private.can_grade_course(uuid, uuid) from public;
revoke all on function private.can_grade_attempt(uuid, uuid) from public;
grant execute on function private.can_grade_course(uuid, uuid) to authenticated, service_role;
grant execute on function private.can_grade_attempt(uuid, uuid) to authenticated, service_role;

-- 2. Course-scoped teacher policies
drop policy if exists "Teachers manage exams" on public.exams;
create policy "Course staff manage exams" on public.exams for all to authenticated
  using (private.can_grade_course(auth.uid(), course_id))
  with check (private.can_grade_course(auth.uid(), course_id));

drop policy if exists "Enrolled students read published exams" on public.exams;
create policy "Enrolled students read published exams" on public.exams for select to authenticated
  using (
    (is_published and private.is_enrolled_in_course(auth.uid(), course_id))
    or private.can_grade_course(auth.uid(), course_id)
  );

drop policy if exists "Teachers manage assignments" on public.assignments;
create policy "Course staff manage assignments" on public.assignments for all to authenticated
  using (private.can_grade_course(auth.uid(), course_id))
  with check (private.can_grade_course(auth.uid(), course_id));

drop policy if exists "Enrolled students read assignments" on public.assignments;
create policy "Enrolled students read assignments" on public.assignments for select to authenticated
  using (
    private.is_enrolled_in_course(auth.uid(), course_id)
    or private.can_grade_course(auth.uid(), course_id)
  );

drop policy if exists "Teachers manage content" on public.course_content;
create policy "Course staff manage content" on public.course_content for all to authenticated
  using (private.can_grade_course(auth.uid(), course_id))
  with check (private.can_grade_course(auth.uid(), course_id));

drop policy if exists "Enrolled students read content" on public.course_content;
create policy "Enrolled students read content" on public.course_content for select to authenticated
  using (
    private.is_enrolled_in_course(auth.uid(), course_id)
    or private.can_grade_course(auth.uid(), course_id)
  );

drop policy if exists "Teachers manage question bank" on public.question_bank;
create policy "Course staff manage question bank" on public.question_bank for all to authenticated
  using (private.can_grade_course(auth.uid(), course_id))
  with check (private.can_grade_course(auth.uid(), course_id));

drop policy if exists "Teachers read submissions" on public.assignment_submissions;
create policy "Course staff read submissions" on public.assignment_submissions for select to authenticated
  using (exists (
    select 1 from public.assignments a
    where a.id = assignment_submissions.assignment_id
      and private.can_grade_course(auth.uid(), a.course_id)
  ));

drop policy if exists "Teachers grade submissions" on public.assignment_submissions;
create policy "Course staff grade submissions" on public.assignment_submissions for update to authenticated
  using (exists (
    select 1 from public.assignments a
    where a.id = assignment_submissions.assignment_id
      and private.can_grade_course(auth.uid(), a.course_id)
  ))
  with check (exists (
    select 1 from public.assignments a
    where a.id = assignment_submissions.assignment_id
      and private.can_grade_course(auth.uid(), a.course_id)
  ));

drop policy if exists "Teachers manage attempts" on public.exam_attempts;
create policy "Course staff manage attempts" on public.exam_attempts for all to authenticated
  using (exists (
    select 1 from public.exams e
    where e.id = exam_attempts.exam_id
      and private.can_grade_course(auth.uid(), e.course_id)
  ))
  with check (exists (
    select 1 from public.exams e
    where e.id = exam_attempts.exam_id
      and private.can_grade_course(auth.uid(), e.course_id)
  ));

drop policy if exists "Teachers manage results" on public.exam_results;
create policy "Course staff manage results" on public.exam_results for all to authenticated
  using (private.can_grade_attempt(auth.uid(), attempt_id))
  with check (private.can_grade_attempt(auth.uid(), attempt_id));

drop policy if exists "Graders read violations" on public.exam_violations;
create policy "Course staff read violations" on public.exam_violations for select to authenticated
  using (private.can_grade_attempt(auth.uid(), attempt_id));

drop policy if exists "Graders read papers" on public.exam_attempt_questions;
create policy "Course staff read papers" on public.exam_attempt_questions for select to authenticated
  using (private.can_grade_attempt(auth.uid(), attempt_id));

drop policy if exists "Graders read all answer grades" on public.exam_answer_grades;
create policy "Course staff read answer grades" on public.exam_answer_grades for select to authenticated
  using (private.can_grade_attempt(auth.uid(), attempt_id));

drop policy if exists "Teachers read course enrollments" on public.enrollments;
create policy "Course staff read enrollments" on public.enrollments for select to authenticated
  using (private.can_grade_course(auth.uid(), course_id));

-- 3. email_outbox: backend-only writes
revoke insert, update, delete on public.email_outbox from anon, authenticated;
grant all on public.email_outbox to service_role;

-- 4. payment_providers: keep gateway config out of any client-readable path
revoke select (config) on public.payment_providers from anon, authenticated;
grant all on public.payment_providers to service_role;

-- 5. Reference/operational tables: signed-in only (no anonymous reads)
drop policy if exists "rooms readable" on public.rooms;
create policy "rooms readable by signed in users" on public.rooms for select to authenticated using (true);
revoke all on public.rooms from anon;

drop policy if exists "buildings readable" on public.buildings;
create policy "buildings readable by signed in users" on public.buildings for select to authenticated using (true);
revoke all on public.buildings from anon;

drop policy if exists "room_schedules readable" on public.room_schedules;
create policy "room_schedules readable by signed in users" on public.room_schedules for select to authenticated using (true);
revoke all on public.room_schedules from anon;

drop policy if exists "program_requirements readable" on public.program_requirements;
create policy "program_requirements readable by signed in users" on public.program_requirements for select to authenticated using (true);
revoke all on public.program_requirements from anon;

drop policy if exists "prerequisite_groups readable" on public.prerequisite_groups;
create policy "prerequisite_groups readable by signed in users" on public.prerequisite_groups for select to authenticated using (true);
revoke all on public.prerequisite_groups from anon;

drop policy if exists "prerequisite_group_items readable" on public.prerequisite_group_items;
create policy "prerequisite_group_items readable by signed in users" on public.prerequisite_group_items for select to authenticated using (true);
revoke all on public.prerequisite_group_items from anon;