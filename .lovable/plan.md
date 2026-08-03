# What's Left to Build — Detailed Plan

Phase 1 (security and trust: real TOTP MFA, recovery codes, exam step-up, password
reset / magic link, audited writes, rate limiting, sanitized rich text) is shipped and
typechecking clean. The external RAG service is out of scope here.

Everything below is what remains, grouped into six stages meant to be executed one at a
time with a check-in between each.

---

## Verified current state

- The database has no fees/invoices, attendance, rooms/timetable, or curriculum
  (prerequisites, grade weighting) tables. `request_payments` exists but is scoped to a
  single request, not to student billing.
- `enrollments` stores one `grade` + `grade_letter` per course — no weighted categories.
- `exam_results` already has a `finalized` flag; `exams` already has `is_published` with
  a working publish toggle in the UI.
- `exam_attempts` still carries `biometric_verified`, written once and never read.
- `/dashboard` is 46 lines with hardcoded `0` KPI values.
- `/ai` (159 lines) and `/assistant` are two separate assistant surfaces.
- Four lists still cap at `.limit(500)`: students, enrollments, messaging, administration.
- Public pages other than `/news` are hardcoded rather than CMS-driven.

---

## Stage A — Safety net (do first, small)

Every later stage is safer with this in place.

- Vitest unit tests for `src/lib/grading.ts`, `src/lib/sanitize.ts`, rate-limit helpers,
  and the `db()` audit proxy.
- Playwright smoke suite covering sign-in, dashboard, exams, requests, admissions, CMS.
- Per-route error boundaries and shared skeleton/empty-state primitives, so one failing
  query stops blanking the app shell.
- Remove `biometric_verified` (or relabel it as unimplemented) so no field implies
  protection that does not exist.

## Stage B — Exam integrity and grading correctness

- Proctoring: focus/visibility heuristics, tab-leave event log, server-enforced attempt
  lock on violation, with a staff unlock path (`unlockExamAttempt` already exists).
- Exam assembly from the question bank: random selection, sections, per-section counts.
- Essay/free-text grading queue: one screen listing ungraded answers across exams.
- Explicit "release results" action wired to the existing `exam_results.finalized` flag,
  so grades are never visible before staff choose.
- Grade book: weighted categories (assignments, midterm, final, participation) per course,
  a grade-book grid for staff, and transcript GPA computed from those weights.

## Stage C — Missing data domains

New schema, each with grants, RLS, and timestamps:

- **Fees and billing**: fee items, invoices, invoice lines, payments, balances per student.
- **Attendance**: session records per course meeting plus per-student status.
- **Curriculum**: course prerequisites, plan-of-study per program, credit rules.
- **Rooms and timetable**: rooms, meeting patterns, term schedule, conflict constraints.

## Stage D — Core journeys

- **Dashboard**: real role-based KPIs, pending-approval queues, recent activity from the
  audit log, quick actions. Replaces the hardcoded stub.
- **Student detail view**: profile, program, document checklist, admission/enrollment
  status timeline, grades, requests — `/students` is directory-only today.
- **Requests loop**: student-initiated transcript request, staff upload of the fulfilled
  document onto the request, configurable multi-stage approval chain for `current_stage`.
- **Realtime** on notifications, requests, admissions, and grading queues, reusing the
  messaging realtime pattern, so approval queues are never stale.

## Stage E — Module completeness

- Course overview page: syllabus, instructors, roster, content, gradebook entry point.
- Timetable/calendar UI on the Stage C schema.
- Attendance taking and reporting.
- Invoices UI plus a payment gateway integration (see Decisions).
- Public routes driven from CMS content with a publish-news flow.
- Email delivery for notifications (Lovable email templates).
- Admissions completion: interview scheduling, document upload at application time,
  conditional offers.
- CSV/Excel bulk import for students, courses, and enrollments.
- Resolve `/ai` vs `/assistant` into one surface, and add an admin view over the existing
  `ai_usage` table so AI spend is visible.

## Stage F — Polish and ops

- Global search / command palette (`cmdk` already installed), breadcrumbs.
- Real pagination for the four `.limit(500)` lists.
- Skeletons and consistent empty states everywhere; responsive wide-table handling.
- CSV/PDF export for rosters, grades, and requests.
- Migrate forms to `react-hook-form` + Zod (deps already installed).
- Optimistic updates for common mutations; CI pipeline.

## Deferred

Scholarships, library resources, alumni tracking, surveys and evaluations,
outcome-based grading. Nothing above is blocked on them.

---

## Decisions needed before the stages that depend on them

1. **Payment provider** for Stage E — built-in payments (Stripe/Paddle via Lovable) vs.
   a local Syrian gateway vs. offline bank transfer with staff confirmation.
2. **Proctoring strictness** for Stage B — lightweight heuristics with warnings, or hard
   lock-and-require-staff-unlock.
3. **Grade weighting model** for Stage B — fixed university-wide weights, or per-course
   configurable categories.
4. **Requests SLA policy** — what counts as a breach and what escalation does.

## Technical notes

- All new tables follow the established order: create table, grants to
  `authenticated`/`service_role`, enable RLS, then role-scoped policies via `has_role`.
- All writes go through `db(table)` so audit entries are produced automatically.
- Server-side enforcement (proctoring locks, result release, approval transitions) lives
  in `createServerFn` handlers with `requireSupabaseAuth`, not in the client.
- Both `en.json` and `ar.json` gain keys for every new surface; layouts stay RTL-safe.
