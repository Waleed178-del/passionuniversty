# Phase 4 — Core Journeys

## What I found

| Area | Today |
|---|---|
| `/dashboard` | 43-line stub: a profile card plus two hardcoded `0` counters. No role branching, no data. |
| `/students` | Directory table only. No links into a per-student view; that view does not exist. |
| `requests` | `requester_id, type, status, current_stage (text), metadata`. No `student_id`, `due_at`, `assigned_to`. Staff pick a status from a dropdown and **type the stage as free text**. No chain, no assignment, no notifications on decision. `request_history` records decisions. |
| Roles | `student, teacher, staff, trainer, company, super_admin`. No registrar, department head, or dean. 39 access policies across 26 tables reference `staff`. |
| Realtime | Publication covers only `conversations, messages, notifications`; only the messaging page subscribes. |
| Terms | `academic_terms` exists but has **zero rows**, so nothing can be scoped to a current term. |
| Data | 0 students, courses, enrollments, requests, assignments, invoices, attendance rows. 69 programs, 7 faculties, 1 profile. |

The empty database is the decisive fact: correctly built pages would render as empty states everywhere. So this phase starts by seeding a realistic demo dataset.

## Workstream 1 — Roles and demo data

**New roles** `registrar`, `department_head`, `dean` added to the role enum. Rather than rewriting 39 existing policies, a registrar/dean/department-head user carries **both** their new role and `staff`, so every existing access rule keeps working untouched. `user_roles` gains optional `scope_faculty_id` / `scope_program_id` so a dean or department head can be pinned to their faculty or program.

Trade-off to be explicit about: at the database level a dean holds staff-level read access, so their **narrowing** to one faculty is enforced in the server functions and UI, not by row-level rules. Tightening that into the database means rewriting those 39 policies — a separate, larger piece of work I'd rather not bundle here.

**Demo dataset** (one migration, literal inserts): an active term plus a past term, ~10 courses with grade categories and offerings, ~20 students across several programs with enrollments and released grades, class sessions with attendance (including two students breaching the absence threshold), invoices with payments and one outstanding balance, and a handful of requests at different stages. Also demo accounts for a teacher, registrar, and dean so each dashboard can actually be viewed.

## Workstream 2 — Dashboard

One server function returns the whole dashboard for the signed-in user in a single call, shaped as `{ role, term, widgets: [{ type, data, updatedAt }] }`. The page renders widgets from that list, so adding a widget later is server-side work only.

| Role | Widgets |
|---|---|
| Student | Current-term courses, recent grades, attendance risk, balance and next due date, pending requests, announcements. Quick actions: request a document, view balance. |
| Teacher | This term's courses with enrollment counts, grading queue depth, per-course absence summary, grades they recently entered. Quick actions: enter grades, open grading queue. |
| Registrar / staff / admin | Enrollment by program, at-risk students (low GPA, attendance breach, unpaid balance), pending approvals by stage, recent admissions and registrations. Quick actions: find a student, open the approval queue. |
| Department head / dean | Enrollment and average grade per program within their scope, faculty workload, policy-breach alerts. Quick action: open analytics. |

Users holding several roles get a switcher; the default is their highest-privilege role.

## Workstream 3 — Student detail page

New route `/students/{id}` with a link from every directory row, and a "my record" entry point for students themselves. Sections: profile and admission record; enrollments and grades per term with GPA trend and a printable transcript view; attendance per course with absence rate against the threshold; financial standing (balance, invoices, payments, receipts); and that student's requests with full decision history.

Visibility by viewer: students see their own record minus staff notes; teachers see only students enrolled in courses they teach, and only the academic and attendance sections; department head and dean see students within their scope; registrar, staff and admin see everything. Each section loads from its own server function so a section the viewer cannot see is never fetched.

## Workstream 4 — Request approval workflow

Stage chains become **database-configurable**: a `request_stage_definitions` table gives each request type an ordered list of stages, each with the role that decides it, whether it needs a document upload, and an SLA in days. `requests` gains `assigned_to`, `due_at`, and `student_id`; decisions continue to land in `request_history`, extended with the decision, reason, and the stage it was made at.

Seeded chains: **document** → registrar review → fulfilment (staff uploads the file) → student collects → closed. **Grade objection** → teacher review → registrar review → decision. **Scholarship** → registrar → dean → decision.

Every decision goes through one server function that validates the actor holds the deciding role for the request's *current* stage, advances (or terminates) the request, writes the history row, notifies the requester and the next approver, and records an audit entry — all in one transaction. Approve, deny, request-more-info, reassign, and withdraw are all handled there. Nobody can skip or reorder a stage from the client.

UI: the request queue groups by stage with counts and an overdue marker, and each request gets a detail view with a stage timeline, decision form, upload area, and download link once fulfilled. Admins get a small screen to edit the stage chains.

## Workstream 5 — Realtime refresh

Realtime is enabled on `enrollments`, `requests`, `request_history`, `attendance_records`, `invoices`, and `payment_records`, and a single reusable hook standardises subscriptions: it takes a table, a row filter, and the queries to refresh, then unsubscribes on unmount. Existing access rules already scope what each subscriber can see.

Wired into the dashboard (grade releases, payment confirmations, request approvals), the request detail and queue (stage changes as they happen), and the student detail page (new attendance, enrollments, grades). Arrivals show a quiet "updated just now" marker rather than a toast per event.

## Technical notes

- All reads go through `createServerFn` in new `dashboard.functions.ts`, `students.functions.ts`, and `requests.functions.ts` modules using `requireSupabaseAuth`, so access is checked server-side as the signed-in user and row-level rules still apply underneath. Writes keep using the existing audited `db()` wrapper; the decision transaction is server-side.
- Access control is layered: row-level rules remain the backstop, server functions enforce scope (teacher-to-their-courses, dean-to-their-faculty, approver-to-their-stage) and strip fields the viewer may not see.
- New route files: `_authenticated/students.$studentId.tsx`, `_authenticated/requests.$requestId.tsx`, plus a rewritten `dashboard.tsx` and widget components. Arabic and English strings added for every new label.
- Migrations needed: role enum additions and `user_roles` scope columns; `request_stage_definitions` plus the new `requests` and `request_history` columns; realtime publication additions; the demo-data seed.

## Dependency reality check

Hard dependencies, already met: Phase 1 audit logging and Phase 3 schemas all exist. Phase 2 grading maths and the released-grades flags exist, so grade widgets read real values.

Soft: attendance and fee rows have no marking or billing UI yet (Phase 5), so those sections read seeded data for now — the read paths are real and will pick up genuine rows the moment those UIs land. Attendance summaries are recomputed by the seed rather than by the not-yet-built attendance API.

## Out of scope

Exam assembly, grading queue, attendance marking, and course scheduling UIs; payment gateway flows; admissions interviews; bulk import; global search, breadcrumbs, pagination polish, exports; new tests and CI.
