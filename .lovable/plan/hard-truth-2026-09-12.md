## Hard Truth

**The F5 fix as written breaks the transcript PDF.** The rule is "a response that is not JSON is converted to the standard envelope." The transcript endpoint returns a PDF, which QA verified as working. That rule converts a working binary download into a 404. Intervene on HTML only, never on content type generally.

**F5 cannot distinguish 405 from 404 at `src/server.ts`.** That layer sees a response, not a route table. Lovable asserted the distinction without saying how it derives it. Without an explicit method manifest for the 21 endpoints, every case becomes 404 and the 405 requirement is silently unmet.

**F1 and F8 are declared "already correct" on code reading alone.** Both directly contradict a live observation QA made on a running system. One of the two readings is wrong. Code reading does not resolve that, a live query does. Specifically, the audit never checked whether `/cms` loads through a server function using elevated credentials, which would make the RLS policy irrelevant and the conclusion false.

**The policy tidy-up is unnecessary risk.** Dropping a duplicate policy and splitting one `ALL` into four delivers zero behaviour change by Lovable's own analysis. You would run a live migration, with no clone and no stated rollback, to make the policy list prettier. Splitting `ALL` also introduces the classic failure where `USING` is written and `WITH CHECK` is forgotten, which breaks editorial writes. Defer it.

**Phase 2 acceptance is unverifiable today.** Checks 6, 7 and 8 require a student with exactly one course, a student with zero, and an instructor with several. The database has 2 students and 1 enrolment. Seed first or the checks pass vacuously, which is precisely how the last sweep produced eight findings on a platform that produced thirty-eight in August.

---

# Fix Pass 2026-09-12 — Refined

## Gate A. Live verification before any code is written

Three questions. Answers are query output, not prose.

**V1. How does `/cms` read its data.**

Trace the loader in `src/routes/_authenticated/cms.tsx`. State whether the read goes through the browser client under the caller's JWT, or through a `.server.ts` function using service-role or any elevated key. If elevated, the RLS policy does not govern that screen and the A0.1 conclusion is void.

**V2. What a student actually sees at `/cms`.**

Sign in as a student. Open `/cms`. Report the row count and the distinct values of the publication-state column. If every row is published, QA misread the screen and F1 is a reachability defect. If any unpublished row appears, F1 is a data leak and V1 explains why.

**V3. What roles the pending account holds.**

Query `user_roles` for `mayarj2002@gmail.com`. Report rows returned. Then separately report `profiles.requested_role` for the same account. If `user_roles` is empty, QA read the requested field and F8 closes. If a row exists, identify which grant path created it, including `seed-demo.server.ts`.

Report V1, V2, V3 and stop. No migration, no code.

## Gate B. Environment prerequisites, owned by me, not by Lovable

Before Phase 2 acceptance runs: seed a student with zero enrolments, a student with exactly one, and an instructor with three or more. Create the `QA2` accounts. No verification is performed under Dr. Attar's credentials again.

## Phase 1 — Authorization, reduced to what is required

**Do:**

1. `src/routes/_authenticated/cms.tsx` refuses non-editorial roles with the standard localized refusal panel. If V1 and V2 confirm the data layer is already correct, this is the fix for F1, not defence in depth. State it that way in the report rather than calling it a secondary measure.

2. If and only if V1 shows an elevated read path, correct that read to run under the caller's identity. That, not the route guard, becomes the fix.

3. F8: no code change. Close it on V3 output, or reopen it with a named grant path.

**Do not:** drop the duplicate anon policy, split the `ALL` policy, or run any migration on `cms_pages` in this pass. Log the tidy-up as a separate deferred ticket with a written down-migration, to be executed when a clone exists.

**Acceptance:**

- Student session at `/cms` receives the refusal panel.

- Student direct query against the pages table returns published rows only, with row count reported.

- Anonymous request to a published public page still renders.

- Editorial staff still list and edit every page, including unpublished.

- An existing approved student signs in and reaches the dashboard unchanged.

- All eight non-editorial consumers listed in A0.1 still return data. Name each one with its observed result.

## Phase 2 — Correctness, with the two defects corrected

**F3 — CourseGate.** Approach approved. Two additions:

- Before wiring, check whether `attendance.tsx`, `teaching.tsx` and `course-selection.tsx` display the same false-negative empty state. If they do, they are in scope. If they do not, say so explicitly. Do not assume.

- Auto-select fires only when the count is exactly 1. Confirm the guard is a strict equality, not a truthiness or "first item" default.

**F4 — stage label.** Approved as written. Add one check: the Arabic label renders under the AR locale, not merely that some label appears.

**F5 — API envelope. Rewritten, this is the corrected specification.**

- Scope: paths under `/api/mobile/v1/` only. Every other path keeps falling through to the SPA.

- Trigger condition: intervene **only when the response content type is HTML**. Never trigger on content type generally.

- Any 2xx response with a non-HTML content type passes through untouched. This explicitly protects the transcript PDF endpoint, which is verified working and must remain so.

- 405 versus 404 requires an explicit manifest of the 21 endpoint paths and their permitted methods, derived from the file-route tree. Produce that manifest as part of the change. If a path is in the manifest and the method is not, return 405. If the path is absent from the manifest, return 404. Both use the standard JSON error envelope.

- If the manifest cannot be derived reliably, stop and report. Do not ship a version that returns 404 for method errors and call the requirement met.

**Acceptance:**

- Student with exactly one course opens assignments. Content loads with no interaction.

- Student with zero courses sees the not-enrolled message, not "no data".

- Instructor with three or more courses sees "choose a course" with nothing selected.

- Student request list shows the same readable stage text as the staff queue for the same record, in Arabic and in English.

- `GET` on the transcript endpoint returns 405 JSON. `POST` on the transcript endpoint still returns a working PDF. Unknown API path returns 404 JSON. A deep SPA route still loads on hard refresh.

## Phase 3 — Polish

**F2.** Approved as written, including hiding the entry when the student has no application.

**F6.** Approved, with the scope expansion declared. Seven selectors change, four more than the finding named. After the change, check the three newly touched screens at 390px in Arabic. `CODE — Title` is longer than `Title` and RTL selectors overflow before LTR ones do.

**F7.** Approved. The instruction to report instead of applying if a flash appears stands.

## Reporting

Per phase: files changed, exact change, each acceptance check with its observed result, and anything skipped with the reason. Findings closed without a code change must cite the live query output that closed them, not the file that was read.