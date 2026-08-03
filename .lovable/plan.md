# Finish the Platform — Phase 3 UI + Operational Gaps

Everything below is scoped from the remaining gap list. The external RAG service and the
deferred modules (scholarships, library, alumni, surveys, outcome-based grading) stay out.

Decisions applied: fees are **read-only plus staff-recorded offline payments now, with a
clean seam for an online gateway later**; prerequisites are a **hard block with a staff
override that requires a reason**; the plan covers the whole list, delivered in six slices
with a check-in between each.

---

## Verified starting point

- Billing tables exist: `invoices` (invoice_number, status, subtotal/discount/total/paid
  amounts, currency, due_at, issued_at, term) and `payment_records` (amount, method,
  status, confirmed_by, provider_* fields already reserved for a future gateway).
  There is **no invoice line-item table** — invoices only carry totals today.
- Attendance tables exist: `class_sessions` (course, offering, room, instructor, date,
  start/end time, session_type, is_cancelled) and `attendance_records` (session, student,
  status, reason, marked_by, marked_at).
- Curriculum tables exist: `program_requirements` (category, is_required,
  credits_toward_degree, recommended_term_number) plus `prerequisite_groups` and
  `prerequisite_group_items` with AND/OR logic — so prerequisite data has a home already.
- Scheduling tables exist: `rooms`, `course_offerings` (capacity, enrolled_count,
  attendance_threshold_rate, per_credit_amount) and `room_schedules` (day_of_week,
  start/end time, weeks_start/weeks_end).
- None of these four domains has a route under `src/routes/_authenticated/`.
- `exam_violations` exists (attempt, kind, severity, detail) but is only surfaced
  per-attempt.
- CI already has an E2E job that passes `E2E_EMAIL` / `E2E_PASSWORD` through as optional
  secrets; the authenticated specs skip when they are absent.

---

## Slice 1 — Fees & Billing UI

- **Schema addition**: `fee_items` (catalogue of chargeable items) and `invoice_lines`
  (invoice, fee item, description, quantity, unit amount) so invoices can be itemised and
  totals derived rather than typed. Plus an `invoice_status` recompute on payment
  confirmation.
- **Staff finance screen** `/fees`: paginated invoice list with filters (status, term,
  student), invoice detail with lines, issue/void actions, and "record payment"
  (cash / bank transfer / cheque) that writes a `payment_records` row and updates
  `paid_amount` and status server-side.
- **Student view**: a Fees tab showing outstanding balance, invoice history and receipts —
  read-only, no checkout.
- **Gateway seam**: all money mutations live in `fees.functions.ts`, so adding online
  checkout later means one new handler writing `provider_*` fields, no UI rework.

## Slice 2 — Attendance

- **Roll-call screen** `/attendance`: pick course + session (or create today's session from
  the offering's schedule), then a roster grid with present / absent / late / excused,
  bulk "mark all present", and a reason field for excused absences.
- **Reports**: per-course attendance rate, per-student history, and a flag when a student
  falls below the offering's `attendance_threshold_rate`.
- **Student view**: their own attendance summary per course.

## Slice 3 — Curriculum, degree audit, prerequisite enforcement

- **Requirements editor** for staff: manage `program_requirements` per program, grouped by
  category with credit totals.
- **Prerequisite editor**: build AND/OR groups per course on the existing
  `prerequisite_groups` tables.
- **Degree audit view**: for a student, requirement categories with completed / in-progress
  / remaining credits and a progress bar; visible on the student detail page and to the
  student.
- **Hard enforcement**: enrollment goes through a server check that evaluates prerequisite
  groups against completed grades and rejects unmet cases. Staff get an override that
  requires a written reason, recorded in the audit log.

## Slice 4 — Rooms & Timetable

- **Rooms admin**: CRUD over `rooms` with capacity, kind and equipment.
- **Schedule builder**: assign meeting patterns to offerings (`room_schedules`) with
  server-side conflict detection across room, instructor and student cohort, blocking
  overlapping bookings.
- **Timetable views**: weekly grid per room, per instructor and per student, and generation
  of `class_sessions` from a pattern for a term (feeding Slice 2's roll-call).

## Slice 5 — Documents & communication

- **Transactional email**: wire the email template system and send on admission decisions,
  request stage changes, invoice issued / payment received, and notification broadcasts,
  with a per-user opt-out honoured.
- **Server-rendered PDFs**: transcripts, invoices/receipts and course rosters produced
  server-side with the university branding, replacing browser print.

## Slice 6 — Operations & code health

- **Cross-exam proctoring overview** for staff: all `exam_violations` across exams and
  attempts, filterable by exam, severity and student, with the existing unlock action.
- **Authenticated E2E in CI**: a seeded, idempotent test user provisioned before the E2E
  job so the authenticated specs run instead of skipping.
- **Type cleanup**: replace the `any` usages, starting with the highest-density files
  (`dashboard.server.ts`, `student-record.server.ts`, `courses.server.ts`,
  `widgets.tsx`), then raise the lint rule from warning to error.

---

## Technical notes

- New tables follow the house order: create table, grants to `authenticated` and
  `service_role`, enable RLS, then role-scoped policies through `has_role` /
  `is_finance_staff`.
- All client writes go through `db(table)` so audit rows are automatic; enforcement that
  must not be bypassable (payment confirmation, invoice totals, prerequisite checks,
  schedule conflicts, result release) lives in `createServerFn` handlers with
  `requireSupabaseAuth`.
- New server functions follow the thin-wrapper convention: `*.functions.ts` declares only
  the server function, logic sits in a matching `*.server.ts`.
- Every new list uses the existing `usePagination` + `Pagination` pattern; every new
  surface gets an error boundary, skeleton and empty state.
- Both `en.json` and `ar.json` gain keys for every new screen, and all new layouts are
  RTL-safe.
- Each slice ends with unit tests for its calculation logic (balances, attendance rates,
  degree audit, conflict detection) plus a Playwright journey.
