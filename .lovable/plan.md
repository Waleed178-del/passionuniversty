# Fix Pass 2026-09-12 — Phase 0 audit, then phased repairs

Audit is complete and below. Two of the eight findings turn out to be already
correct at the data layer; those are reported rather than "fixed" so nothing is
changed on a false premise.

## Phase 0 — Audit results

### A0.1 Access rules on the website content pages table (`cms_pages`)
Three policies exist today:

| Policy | Command | Roles | Condition |
| --- | --- | --- | --- |
| Public read published pages | SELECT | anon, authenticated | `is_published` |
| Public can read published cms pages | SELECT | anon | `is_published` (duplicate of the above) |
| Admins manage pages | ALL | authenticated | `has_role(super_admin)` OR `has_role(staff)` |

Finding: unpublished pages are **not** readable by ordinary signed-in accounts
today — the authenticated SELECT policy is already filtered to published rows.
What QA saw is the editor screen `/cms` being *reachable* by any signed-in
account (it renders a list and edit controls, and the underlying read simply
returns published rows). So F1 is a reachability defect, not an unpublished-data
leak. Planned work: tidy the policy set into exactly the three access classes
requested (drop the duplicated anon policy, keep published-only read for
anon + authenticated, split the admin policy into an explicit read-all plus
write policies for editorial roles `super_admin`/`staff`), and additionally stop
non-editorial accounts reaching the editor screen. No write capability is added
to any other role.

Consumers of the same path: `src/lib/cms.ts`, `src/lib/cms-blocks.server.ts`,
`src/lib/dashboard.server.ts`, `src/lib/search.server.ts`, `src/routes/news.tsx`,
`src/components/public/NewsStrip.tsx`, `src/components/public/faculty/FacultyEngagement.tsx`,
`src/routes/_authenticated/cms.tsx`. Only the last one is editorial; all others
read published rows and keep working under the target policy (anonymous
included).

### A0.2 Where the student role is granted
- Sign-up: trigger `on_auth_user_created` → `handle_new_user()`. It inserts a
  `profiles` row with `account_status = 'guest'` and a *requested* role only.
  **It grants no role.**
- Approval: `src/lib/accounts.server.ts` `applyDecision()` (lines ~118–150)
  inserts the row in `user_roles` and flips `account_status` to `approved`.
- Other grant paths, both privileged and deliberate: `src/lib/mpa.server.ts`
  (`role.bulk_grant`, super-admin, dual approval), `src/routes/_authenticated/teachers.tsx`
  (staff grants a teacher role), `src/lib/seed-demo.server.ts` (demo seeding).

Finding: F8 is already implemented as required — the role is granted at approval,
not at sign-up. No query depends on a role existing before approval; the
unapproved account is parked on `/pending` by the gate in
`src/routes/_authenticated/route.tsx`, which stays untouched. Nothing to change;
acceptance check 4 will simply be verified.

### A0.3 Single source of truth for workflow stage labels
Table `request_stage_definitions` (`stage_key`, `label_ar`, `label_en`), loaded
by `loadWorkflowContext()` in `src/lib/requests-workflow.server.ts` (~line 487).
Staff read it with their own client; students already receive the same rows
through a privileged read stripped of internal config. The staff queue resolves
labels in `src/routes/_authenticated/requests.tsx` lines 594 and 714–726. The
student table at line 267 prints `r.current_stage` raw — that is F4. The label
data is already available to the student view, so no second mapping is needed.

### A0.4 Request routing / API vs SPA fall-through
Mobile endpoints are TanStack file routes under `src/routes/api/mobile/v1/`
(21 files) with per-method `server.handlers`. There is no catch-all guard, so an
unknown path such as `/api/mobile/v1/support` and an unsupported method both fall
through to the SPA shell and answer HTML 200/404. Single choke point for the fix:
`src/server.ts` `fetch()` (it already post-processes every response for cache and
security headers).

### A0.5 Screens rendering a course selector
`assignments.tsx`, `exams.tsx`, `grading.tsx`, `gradebook.tsx`, `attendance.tsx`,
`teaching.tsx`, `course-selection.tsx`. All use `useAccessibleCourses()` from
`src/lib/lms.ts`; each formats the option label inline in its own way.

## Phase 1 — Authorization layer

1. Migration on `cms_pages` only: replace the two overlapping read policies with
   one published-only SELECT for `anon` + `authenticated`; replace the single
   `ALL` policy with an editorial read-all SELECT plus INSERT/UPDATE/DELETE
   policies for `super_admin`/`staff`. Grants unchanged.
2. `src/routes/_authenticated/cms.tsx`: non-editorial accounts get the standard
   refusal panel instead of the editor (defence in depth, not the fix itself).
3. F8: no code change — verified as already correct (see A0.2).

Acceptance: signed-in non-editorial direct query returns published rows only;
anonymous published page still renders; editorial staff still list and edit
everything; a brand-new account holds no role; an existing approved student
signs in and lands on the dashboard unchanged.

## Phase 2 — Correctness

- **F3**: one shared component (`src/components/common/CourseGate.tsx`) rendering
  the three states — no courses / exactly one (auto-select, fires only when the
  count is exactly 1) / more than one ("choose a course"). Wired into
  `assignments.tsx`, `exams.tsx`, `grading.tsx`, `gradebook.tsx`. Bilingual keys
  added to `src/i18n/en.json` and `ar.json`.
- **F4**: `requests.tsx` line 267 resolves the label from the already-loaded
  stage definitions (same source as the staff queue), falling back to the raw
  code when no definition matches.
- **F5**: guard in `src/server.ts` — for paths under `/api/mobile/v1/` only, a
  response that is not JSON is converted to the standard envelope: 405 when the
  path exists but the method is unsupported, 404 when the path is unknown. All
  other paths keep falling through to the SPA, verified by a hard refresh on a
  deep client route.

## Phase 3 — Polish

- **F2**: split the sidebar entry — students see "My Application / طلبي" pointing
  at the applicant view, hidden when they have no application; the staff triage
  entry keeps its name and staff-only visibility.
- **F6**: one formatter (`formatCourseLabel` in `src/lib/lms.ts`) producing
  `CODE — Title`, used by all seven selectors from A0.5.
- **F7**: reconcile the pre-paint theme script with SSR markup so the hydration
  warning disappears without a flash; if the only fix introduces a flash, report
  instead of applying.

## Not doing
No schema/table changes, no state-machine changes, no account or role-grant data
changes, no backfill or revocation, no restyling, and nothing in payments, live
sessions, or the mobile app.

## Reporting
Each phase stops with a report: files changed, exact change, acceptance checks
run with observed results, and anything deliberately skipped.
