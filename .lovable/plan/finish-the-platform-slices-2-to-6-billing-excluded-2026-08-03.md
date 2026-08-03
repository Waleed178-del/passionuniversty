# Finish the platform — Slices 2 to 6 (billing excluded)

Fees/billing is done for now and stays untouched. This plan covers the remaining
five slices, built in order, each verified before moving on.

## Slice 2 — Attendance

- New `/attendance` screen with two faces:
  - **Teacher/staff**: pick course + term, see the list of class sessions, create a
    session (date, time, type, room), then take roll call — one row per enrolled
    student with present / absent / late / excused, plus a note. Bulk "mark all
    present" and a save that writes every row in one go.
  - **Student**: their own attendance per course with an attendance percentage and
    a warning when they cross the absence threshold.
- **Attendance reports**: per-course summary table (students by attendance rate,
  absence counts, at-risk flag) reachable from the course page and from
  `/reports`.
- Session list and roster are paginated/bounded like the rest of the app.

## Slice 3 — Curriculum, degree audit, prerequisite enforcement

- **Curriculum admin** (staff): manage `program_requirements` per program —
  category (core/major/elective/general/capstone), required credits, and the
  courses that satisfy each requirement. Manage prerequisite groups per course
  (all-of / any-of logic).
- **Degree audit / progress view**: for a student, requirement-by-requirement
  progress — credits earned vs required, completed courses, in-progress courses,
  remaining options, and an overall completion percentage. Visible to the student
  on their own record and to staff on the student detail page.
- **Hard prerequisite block at enrollment** (as chosen earlier): a single server
  check that evaluates prerequisite groups against completed enrollments and
  refuses the enrollment when unmet, returning which requirement failed. Applied
  to every enrollment path — staff enrolling a student and self-enrollment — with
  a clear message in the UI. Staff keep an explicit, audit-logged override.

## Slice 4 — Rooms & timetable

- **Rooms & buildings CRUD** (staff): buildings, rooms with kind and capacity,
  active/inactive.
- **Course offerings & schedule**: per term, define offerings (course, section,
  instructor, capacity, enrollment status) and their weekly meeting pattern with
  room assignment.
- **Conflict detection**: before saving a schedule entry, reject overlaps for the
  same room, the same instructor, and the same section, and warn when the
  enrollment capacity exceeds the room capacity. Conflicts are reported with the
  clashing entry named.
- **Timetable views**: weekly grid per term filterable by room, instructor, or
  course, and the student's own timetable.

## Slice 5 — Transactional emails & server-rendered PDFs

- **Emails**: wire the notification points that matter — admission decision,
  request status change, invoice issued, grade released. Each point writes the
  in-app notification (works today) and hands off to a single email dispatch
  helper with branded bilingual templates.
  - Actually sending email needs a sender domain you own; none is configured yet.
    Everything up to the send is built now, and the send switches on as soon as
    the domain is set up. I'll surface the setup step during this slice.
- **PDFs**: server-generated PDF downloads for transcript, invoice, and class
  roster, replacing browser print. Generated with a pure-JS PDF library that runs
  in the app's server runtime, with the university branding, bilingual labels, and
  the same numbers the on-screen views show (no second source of truth for grades
  or money).

## Slice 6 — Operations polish

- **Cross-exam proctoring overview** (staff): one screen listing violations across
  all exams and attempts — filterable by exam, student, and severity — with a
  jump into the individual attempt.
- **Authenticated E2E in CI**: seed a dedicated test student and test staff user,
  log in through the UI in the Playwright setup, and run the authenticated specs
  (dashboard, enrollment, roll call, request submission) in the pipeline.
- **Type cleanup**: replace the `any` usage across routes with the generated
  database row types, starting with the newest screens, and turn the lint rule
  from warning into an error so it does not regress.

## Verification per slice

Each slice ends with: typecheck clean, unit tests for any new calculation
(attendance %, requirement progress, conflict detection), a smoke check that the
new routes render, and the full existing suite still green.

## Technical notes

- All writes go through the existing audited-mutation path so nothing new escapes
  the audit log; new server logic follows the `*.server.ts` + thin
  `*.functions.ts` split already used by fees, grading, and requests.
- Prerequisite evaluation, attendance percentage, and conflict detection each live
  in one shared module with unit tests, so the UI never re-implements the rule.
- Existing tables cover all of this; migrations only add what is missing (e.g. a
  prerequisite-override audit field) plus the RLS and grants that go with it.
- No new backend service, and the external RAG service stays out of scope.
