# 02 — Data model

76 tables in `public`, all with RLS enabled and explicit `GRANT`s. This document
groups them by domain and records the invariants that are enforced in the
database rather than in application code.

## 2.1 Global conventions

- Primary keys are `uuid` with `gen_random_uuid()` defaults.
- `created_at` / `updated_at` are `timestamptz not null default now()`;
  `updated_at` is maintained by the `set_updated_at()` trigger, wired per table.
- Bilingual content is stored as paired columns (`*_ar`, `*_en`). Arabic text
  columns use the `ar-x-icu` collation so sorting matches Arabic expectations.
- No foreign keys point at `auth.users` except through `profiles.id`.
- Never use a `CHECK` constraint for time-dependent rules (`expire_at > now()`);
  those live in triggers, because `CHECK` must be immutable.
- Money is `numeric(14,2)`; percentages and weights are `numeric`.

## 2.2 Identity, roles and profiles

| Table | Purpose |
| --- | --- |
| `profiles` | One row per auth user: `full_name_ar`, `full_name_en`, `email`, avatar, `mfa_enabled` |
| `user_roles` | `(user_id, role app_role)` unique pair — the **only** role store |
| `roles_permissions` | Reference matrix of role capabilities |
| `mfa_recovery_codes` | Hashed single-use TOTP recovery codes |
| `data_change_requests` | Requests to change locked identity fields |
| `audit_log` | `actor_id`, `action`, `entity`, `entity_id`, `metadata` jsonb |
| `rate_limit_events` | Sliding-window counters for sensitive actions |

`app_role`: `student`, `teacher`, `staff`, `trainer`, `company`, `super_admin`,
`registrar`, `department_head`, `dean`, `student_affairs`, `exam_board`,
`finance_staff`.

**Invariants**

- `handle_new_user()` (AFTER INSERT on `auth.users`) creates the `profiles` row
  and grants the default `student` role.
- `protect_profile_identity_fields()` silently reverts self-edits of
  `full_name_ar`, `full_name_en`, `email` unless the actor is privileged, the
  caller is `service_role`, or the session flag `app.profile_change_approved` is
  `on` — set only inside `decide_profile_change()`.
- `protect_profile_mfa_flag()` prevents clients from flipping `mfa_enabled`;
  only the server MFA enrolment path (service role) may change it.
- Roles are never read directly inside a policy on `user_roles`; policies call
  `SECURITY DEFINER` helpers to avoid recursive RLS.

## 2.3 SIS — academic structure and student records

| Table | Purpose |
| --- | --- |
| `faculties`, `programs`, `courses` | Academic catalogue; `courses.credits` drives GPA |
| `academic_terms` | Terms with date ranges; the scheduling and GPA time axis |
| `students` | Student record linked to a profile and a program |
| `admissions` | Applications; `admission_status`, `admission_decision`, `offer_response` |
| `interview_slots`, `interviews` | Admission interviews (`interview_mode`, `interview_status`, `interview_result`) |
| `enrollments` | `(student, course, term)` with `grade`, `grade_letter`, `grade_code` |
| `course_offerings` | A course delivered in a term (`offering_enrollment_status`, capacity) |
| `instructor_assignments`, `course_instructors` | Teaching assignments — the basis of teacher scoping |
| `study_plans`, `study_plan_courses` | Per-student plan (`study_plan_course_status`) |
| `program_requirements`, `prerequisite_groups`, `prerequisite_group_items` | Curriculum rules |
| `transcripts`, `student_documents` | Issued documents |
| `student_id_cards` | CR80 card registry (issue / revoke) |

**Invariants**

- `enforce_prerequisites()` (BEFORE INSERT on `enrollments`) raises
  `PREREQUISITES_NOT_MET: <codes>` unless the caller is `service_role` — that
  escape hatch is how a registrar override is applied deliberately.
- `unmet_prerequisites(student, course)` is the single evaluation routine: it
  handles `all`/`any` group logic (`prerequisite_logic`), minimum letter grade via
  `grade_points_for_letter`, corequisites (concurrent enrolment counts),
  `min_credits_completed`, and `min_standing_term`.
- `student_credits_earned(student)` counts credits where `grade_code = 'P'` or a
  numeric `grade >= 50`. This is the one definition of "earned credits".

## 2.4 LMS — teaching, assessment, attendance

| Table | Purpose |
| --- | --- |
| `course_content` | Lessons and materials (`content_type`: text/file/video/mixed) |
| `assignments`, `assignment_submissions` | Work and submissions with grades and feedback |
| `course_grade_categories` | Weighted categories per course (`weight` numeric) |
| `class_sessions` | Scheduled meetings (`session_type`) |
| `attendance_records` | Per-student per-session `attendance_status` |
| `course_attendance_summary` | Denormalised attendance rollup per student/course |

**Invariants**

- `enforce_category_weight_total()` (AFTER INSERT/UPDATE/DELETE, statement-level)
  rejects any change that pushes a course's category weights above 100 (with a
  0.0001 float tolerance).
- Attendance percentages are computed by `src/lib/attendance-calc.ts`, which
  treats `excused` separately from `absent` so it cannot silently penalise.

## 2.5 Exams and integrity

| Table | Purpose |
| --- | --- |
| `question_bank` | Reusable questions (`question_type`, `question_difficulty`) |
| `exams`, `exam_sections`, `exam_questions` | Exam assembly: sections with weights, ordered questions |
| `exam_attempts`, `exam_attempt_questions` | Attempt state, timing, per-attempt question set |
| `exam_answer_grades` | Manual marks for short-answer/essay |
| `exam_results` | Final per-attempt result |
| `exam_violations` | Soft-lockdown proctoring events |

`question_type`: `mcq_single`, `mcq_multi`, `true_false`, `short_answer`, `essay`.
Objective types auto-grade; the other two enter the `/grading` queue.

## 2.6 Requests, support and service workflows

| Table | Purpose |
| --- | --- |
| `requests` | Student/staff requests (`request_type`, `request_status`) |
| `request_transitions` | **Data-driven FSM**: legal `(type, from_status, to_status)` triples |
| `request_stage_definitions` | Multi-stage approval definitions with SLA metadata |
| `request_history` | Immutable trail of stage decisions |
| `request_payments` | Fees attached to a request |
| `support_tickets`, `support_ticket_messages` | Threaded support with `internal_note` |
| `print_jobs` | Async batch export queue (`print_job_status`) |
| `notifications` | Fan-out inbox (`notification_source`) |

**Invariants**

- `assert_request_transition()` (BEFORE UPDATE on `requests`) raises
  `ILLEGAL_TRANSITION: <from> -> <to> for <type>` when the triple is absent from
  `request_transitions`. Adding a workflow path is a *data* change, not a code
  change. `service_role` bypasses it for migrations and repairs.
- `touch_support_ticket()` (AFTER INSERT on messages) advances
  `last_activity_at`, recomputes `support_ticket_status` (student reply → `open`,
  agent reply → `answered`, internal notes never move it), and inserts the
  requester notification — so the status can never drift from the thread.
- `claim_print_job()` pops one `pending` job under `FOR UPDATE SKIP LOCKED` plus a
  transaction advisory lock, so concurrent workers cannot claim the same job.

## 2.7 Finance

| Table | Purpose |
| --- | --- |
| `fee_items`, `fee_schedules` | Catalogue (`fee_category`) and per-program/term schedules |
| `invoices` | Header: `subtotal_amount`, `discount_amount`, `total_amount`, `paid_amount`, `invoice_status`, `due_at` |
| `invoice_lines`, `invoice_line_items` | Line detail with `line_total` |
| `payment_records` | Recorded payments (`payment_status`) |
| `receipts` | Issued receipts |
| `student_balances` | Per-student balance rollup |
| `payment_providers` | Provider registry and config (service-role readable only) |
| `payment_attempts` | Online checkout attempts (`payment_attempt_status`), unique `idempotency_key` |
| `payment_webhook_events` | Gateway callbacks, unique `(provider_code, event_ref)` |

**Invariants — the money rules**

1. `recompute_invoice_totals()` (AFTER any change to `invoice_lines`) sets
   `subtotal_amount = SUM(line_total)` and
   `total_amount = GREATEST(subtotal - discount, 0)`. Totals are never client input.
2. `recompute_invoice_payment_state()` (AFTER any change to `payment_records`)
   sets `paid_amount = SUM(amount WHERE status='confirmed')` and derives
   `invoice_status`: `cancelled`/`draft` are sticky; fully paid → `paid`;
   partly paid → `partial`; past `due_at` → `overdue`; otherwise `issued`.
3. `settle_payment_attempt(provider, ref, status, payload, failure_reason)` is the
   only path that turns a gateway result into a `payment_records` row. It takes a
   transaction-level advisory lock on the provider reference and treats terminal
   statuses as no-ops, so webhook + reconciliation + manual retry cannot
   double-credit.

## 2.8 CMS, media and communication

| Table | Purpose |
| --- | --- |
| `cms_pages` | Pages and news (`cms_page_type`), bilingual, plus a versioned `blocks` jsonb |
| `media_assets` | Uploaded media with required bilingual alt text |
| `knowledge_base` | FAQ / grounding corpus for the assistant |
| `email_templates`, `email_outbox` | Bilingual templates and the send ledger (`email_status`) |
| `conversations`, `conversation_participants`, `messages` | Realtime messaging |
| `ai_usage` | Assistant usage accounting |

**Invariants**

- `validate_cms_blocks_media()` (BEFORE INSERT/UPDATE on `cms_pages`) walks
  `blocks->'blocks'`, and for every `media_id` raises `MEDIA_ASSET_NOT_FOUND` or
  `MEDIA_ASSET_MISSING_ALT`. Accessibility is therefore a storage-level guarantee:
  a page cannot be saved referencing media without Arabic *and* English alt text.
- The `blocks` payload is additionally validated by the Zod schema in
  `src/lib/cms-blocks.ts` (schema version `1.0.0`) before it reaches the database.

## 2.9 Rooms and timetable

| Table | Purpose |
| --- | --- |
| `buildings`, `rooms` | Physical inventory (`room_kind`, capacity) |
| `room_schedules` | Bookings that the conflict engine validates |

Conflict detection (room double-booking, instructor clash, section clash) is pure
logic in `src/lib/timetable.ts` with unit coverage, and is applied server-side
before a booking is written.

## 2.10 Reading the schema safely

Use `supabase--read_query` for columns, policies and foreign keys. When changing
schema, every `CREATE TABLE` in `public` must be followed, in the same migration
and in this order, by: `GRANT` → `ENABLE ROW LEVEL SECURITY` → `CREATE POLICY`.
A table without grants is unreachable through the Data API even with correct
policies.
