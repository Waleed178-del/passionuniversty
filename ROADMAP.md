# PIU Platform Roadmap

Prioritized remediation roadmap derived from the recent codebase audit. The React-side RAG
integration (`/assistant`, `/knowledge-base`, `src/services/ragApi.ts`, `docs/rag-api-contract.md`)
is complete and only needs `VITE_RAG_API_URL` configured — everything below is what remains.

Effort key: **S** (<1 day) · **M** (1–3 days) · **L** (~1 week) · **XL** (multi-week).

---

## Verification notes (audit corrections)

The audit list was spot-checked against the current code. It is broadly accurate, with these
corrections:

- `recordAudit` exists in `src/lib/admin.functions.ts` and is referenced nowhere else in `src/`.
  This confirms audit logging is one systemic pattern gap, not scattered partial coverage.
- **MFA is cosmetic.** `profiles.mfa_enabled` is only a toggle in `/settings`. `exams.tsx` sets
  `mfa_verified: !exam.requires_mfa` when an attempt starts, so an exam marked "requires MFA"
  begins with `mfa_verified = false` and nothing ever challenges or blocks it. `locked` is written
  on submit/lock but enforces nothing client- or server-side. `biometric_verified` is written once
  as `false` and never read. This is worse than absent — it reads as protection that does not exist.
- No auth recovery flows exist anywhere: no `resetPasswordForEmail`, `signInWithOtp`, or `verifyOtp`.
- Several "missing" items already have their dependencies installed: `react-hook-form` +
  `@hookform/resolvers` + `zod`, `cmdk` (command palette), `input-otp` (TOTP entry), plus
  `src/components/ui/skeleton.tsx` and `src/components/ui/form.tsx` — all present but effectively
  unused in routes. These are wiring tasks, not greenfield builds.
- `.limit(500)` appears in only four routes (`students`, `messaging`, `enrollments`,
  `administration`), so the pagination gap is narrower than "most lists".
- `src/routes/news.tsx` does read `cms_pages`; the other public routes (`about`, `faqs`,
  `accreditations`, `admissions-info`, `programs-info`) are hardcoded. CMS wiring is partial, not zero.
- Error boundary: only `src/routes/__root.tsx` has one — confirmed.
- `/ai` and `/assistant` both exist as separate routes — confirmed duplicate surface.

---

## Phase 0 — Minimal safety net (pulled forward)

The lack of tests actively makes the Phase 1–3 security work riskier to ship, so a thin
test/CI base comes first rather than last.

| Item | Risk / value rationale | Effort | Dependencies |
|---|---|---|---|
| Vitest + unit tests on grading and RLS-sensitive helpers | Without tests, every later security refactor is a blind change | S | Blocks safe refactors in P1–P3 |
| Playwright smoke suite over key routes | Cheap regression cover across 20+ routes | M | Decision: testing framework / CI provider |
| Leaf-route error boundaries + shared skeleton and empty-state primitives | One failing query currently blanks the whole app shell | S | Reused by every later phase |

## Phase 1 — Security and trust foundations

Outranks feature completeness: the platform handles admissions, exams, and grades.

| Item | Risk / value rationale | Effort | Dependencies |
|---|---|---|---|
| Real TOTP MFA (enroll, QR, verify, recovery codes) | Highest-risk item; existing fields imply protection that isn't there | L | Blocks exam MFA challenge |
| Enforce MFA at login and before exam start; make `locked` gate attempts server-side | Academic integrity; removes false sense of security | M | Blocked by TOTP |
| Remove or explicitly mark `biometric_verified` until a real flow exists | Misleading security surface | S | — |
| Forgot-password, email verification, magic link | Users can be permanently locked out today | M | — |
| Audit-logging infrastructure: one mutation wrapper recording actor/table/row/diff, plus broad rollout, plus a lint rule enforcing it | Compliance and dispute resolution on grades and admissions; systemic, not per-table | L | Wrapper first, then rollout across CRUD |
| Rate limiting on auth endpoints and file uploads | Brute force and storage abuse | M | Reuses the existing AI limiter pattern |
| Centralized sanitization for CMS / rich text | Stored XSS on public pages | S | Blocks CMS-driven public routes |

## Phase 2 — Exam integrity and grading correctness

Within module work, exam- and grade-adjacent items outrank convenience features.

| Item | Risk / value rationale | Effort | Dependencies |
|---|---|---|---|
| Proctoring flow (focus/visibility heuristics, attempt lock, tab-leave events) | Exam integrity | L | Decision: proctoring strictness; blocked by MFA |
| Essay / free-text grading queue | Staff cannot grade efficiently; blocks result release | M | — |
| Explicit publish/hide action for `exam_results` | Premature grade disclosure is unrecoverable | S | — |
| Exam assembly from question bank (randomization, sections) | Reduces cheating; high staff value | M | — |
| Grade book model: weighted categories + grade-book view | One grade per enrollment cannot express real policy | L | Needs grade-weighting/curriculum decision; blocks accurate transcripts |

## Phase 3 — Blocking data domains and core journeys

Net-new schemas appear here, not in a final phase, because later features are blocked on them.

**Status: all four schemas are applied.** Design and API contracts:
[docs/phase3-domain-contracts.md](docs/phase3-domain-contracts.md). Locked decisions —
generic payment-provider abstraction (Syriatel Cash / Sham Cash pluggable, seeded inactive),
mixed flat + per-credit billing with waivers and scholarships, absence-rate threshold for
attendance (default 25% per offering), full prerequisite model (AND/OR groups, minimum
grade, co-requisites, standing thresholds).

| Item | Risk / value rationale | Effort | Dependencies |
|---|---|---|---|
| ~~Fees / invoices / payments schema~~ **done** | Prerequisite; e-payments cannot start without it | M | Unblocks payments UI (Phase 4) |
| ~~Attendance schema~~ **done** | Prerequisite for attendance UI and reporting | S | Unblocks attendance tracking (Phase 4) |
| ~~Course prerequisites / curriculum schema~~ **done** | Prerequisite for grade weighting, plan-of-study, enrollment validation | M | Unblocks degree audit + registration checks |
| ~~Rooms / timetable schema~~ **done** | Prerequisite for schedule and calendar | M | Unblocks timetable UI (Phase 4) |
| Fees / attendance / curriculum / timetable server-function layer | Schema without an API is unusable; money and eligibility writes must be transactional | L | Contracts doc §2–§5 |
| Backfill `enrollments.offering_id` from course offerings | Attendance and timetable joins depend on offerings | S | Offerings populated |

| Student detail view: profile, document checklist, status timeline | Core staff journey; `/students` is directory-only | L | — |
| Student-initiated transcript request | Core student journey (staff-only today) | M | Requests module |
| Staff upload of the fulfilled document back onto a request | Closes the request loop | S | — |
| Configurable multi-stage approval chain for `requests.current_stage` | Field exists, workflow does not | L | — |
| Realtime for notifications, requests, admissions, grading | Stale approval queues cause duplicate or missed action | M | Reuses messaging realtime pattern |
| Dashboard: real KPIs, pending approvals, activity feed, role-based widgets | First screen after login is a stub with hardcoded zeros | L | Benefits from audit log + realtime |

## Phase 4 — Module completeness

| Item | Risk / value rationale | Effort | Dependencies |
|---|---|---|---|
| Course overview page (syllabus, instructors, roster) | Core LMS journey; `/courses` is a flat CRUD table | M | — |
| Timetable / calendar UI | High staff and student value | L | Rooms schema |
| Attendance tracking and reporting | Program compliance requirement | M | Attendance schema |
| E-payments: invoices UI + gateway integration | Revenue path | L | Fees schema; provider decision |
| SLA tracking and escalation for requests | Service quality | M | SLA policy decision |
| Public routes driven from CMS + publish-news flow | Content edits currently require a code change | M | Sanitization (Phase 1) |
| Email delivery for notifications | In-app-only notifications get missed | M | — |
| Admissions: interview scheduling, application-time document upload, conditional offers | Completes the admissions funnel | L | Student detail view |
| CSV/Excel bulk import (students, courses, enrollments) | Onboarding at scale; convenience, not integrity | M | — |
| Resolve `/ai` vs `/assistant`; add an admin `ai_usage` / credit view | Duplicate surface confuses users; spend is currently invisible | S | Retire-vs-keep decision |

## Phase 5 — UX polish and ops hardening

Safe to sequence after functional gaps, given the Phase 0 test base.

| Item | Risk / value rationale | Effort | Dependencies |
|---|---|---|---|
| Global search / command palette (`cmdk` already installed) | Navigation speed across many modules | M | — |
| Breadcrumbs | Orientation | S | — |
| Skeletons and consistent empty states everywhere | Perceived quality | M | Phase 0 primitives |
| Real pagination in the four `.limit(500)` lists | Correctness at scale | M | — |
| Responsive handling for wide tables | Mobile usability | M | — |
| CSV/PDF export for rosters, grades, requests | Staff workflows | M | — |
| Zod + `react-hook-form` migration for forms | Validation consistency; deps already present | L | — |
| Optimistic updates for common mutations | Responsiveness | M | — |
| CI/CD pipeline | Ship confidence | M | CI provider decision |
| First-time onboarding / guided tour | Nice-to-have | M | — |
| Service worker / offline support | Lowest priority | L | — |

## Deferred

Net-new domains nothing earlier is blocked on: scholarships · library / learning resources ·
alumni tracking · surveys and evaluations · outcome-based grading.

---

## Decisions needed

These are choices, not engineering tasks. None is answered here.

1. **Payment gateway / provider** for e-payments.
2. **SLA policy design** for requests: what counts as a breach, what escalation does, per request type.
3. **Retire `/ai` or keep it** as a fallback to `/assistant`.
4. **Testing framework and CI provider.**
5. **Proctoring strictness**: lockdown-style enforcement vs. lighter heuristics.
6. **Migration strategy for net-new data domains**: all at once vs. incrementally per feature.
7. **Grade-weighting / curriculum model shape** — drives the Phase 2 grade book and Phase 3 prerequisites.

---

## Execution note

Execution should proceed one phase at a time, with a check-in and re-scoping before starting the
next. Each phase's findings will shift the estimates in the phases after it, several items are
blocked on the decisions above, and the schema work in Phase 3 will surface constraints that change
Phase 4 scope. This pass ends at the plan — no application code was written or modified.


---

## September 2026 approved decisions — status

| Decision | State | Where it lives |
|---|---|---|
| Operations alerts go to one static group address, two named members minimum, 4-hour escalation to one designated person | Implemented; **waiting on the group mailbox and escalation address being recorded** — nothing sends until then | `src/lib/ops-alert-routing.ts`, `src/lib/ops-jobs.server.ts` (`alert_escalation_watch`), Acknowledge button on `/ops` |
| Authoritative retention (5y rejected/withdrawn, enrolment + 6y, transcripts permanent, 6y dismissed), legal-hold blocks, verbatim refusal wording | Implemented; the old 1-year figure is gone | `src/lib/gdpr-retention.ts`, `src/lib/gdpr.server.ts`, `legal_holds` |
| Partial (middle-digit) ID search stays out of scope; exact match and last-4 + name only | Held by decision, guarded by tests | `src/lib/national-id.server.ts`, `src/lib/national-id-lookup.test.ts` |
| Approved leave drives the timetable: reassign or cancel per class, cancellation notifies students, leave processed only when nothing is pending | Phase 1 implemented (human decides each class) | `src/lib/leave-schedule.server.ts`, `leave_schedule_tasks`, `src/components/requests/LeaveScheduleTasks.tsx` |
| Phase 2 substitute-eligibility model (competency → course) | Deliberately future work | — |

Internal bookkeeping tables (`app_metric_increments`, `job_leases`) now carry explicit
no-client-access rules so "no policies" can no longer be mistaken for an oversight.
