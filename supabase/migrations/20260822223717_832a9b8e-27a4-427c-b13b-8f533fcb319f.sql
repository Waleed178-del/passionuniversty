-- QA v1.2 item 1: server-side guard against double-submission.
-- A user may hold at most one ACTIVE application (draft/submitted/under_review/conditional_accept).
-- Rejected applications do not block re-applying; final_accept means enrolled (new application allowed).
create unique index if not exists students_single_active_application
  on public.students (user_id)
  where admission_status in ('draft', 'submitted', 'under_review', 'conditional_accept');