# Final Cleanup — Prioritized Plan

## One correction to the earlier gap list

Proctoring violations are **already surfaced to staff**: the exam results view loads
`exam_violations` per attempt (kind, severity, timestamp) alongside each attempt. So
"no proctoring review screen" is wrong — what's missing is only a cross-exam violations
overview, which is optional. It drops out of the plan as a task and becomes a decision.

Two other corrections found while verifying:

- Exams, assignments and learning lists are not `.limit(500)` — they are **unbounded**
  `select("*")` reads. That is worse than a capped list and moves pagination up in priority.
- Admissions already orders server-side; it just lacks a page window.

## Decisions needed (not guessed here)

| # | Decision | What it blocks |
|---|---|---|
| D1 | Payment provider (Stripe vs Paddle vs bank transfer / manual reconciliation only) | Fees checkout. Invoice/balance/history UI is **not** blocked — it can ship read-only first. |
| D2 | Is transactional email required for launch, or are in-app notifications enough? | Admissions decision, request approval, grade release emails. Needs a sender domain you own. |
| D3 | PDFs: keep browser print-to-PDF, or add server-rendered documents? If server-rendered, transcripts only or invoices too? | Official transcript / invoice documents. |
| D4 | Type debt: fix all 203 `any` warnings, fix only data-layer ones, or leave tracked? | Nothing. Pure hygiene. |
| D5 | Cross-exam violations overview + a violation → invalidate-attempt action: needed, or is per-attempt review enough? | Optional proctoring screen. |
| D6 | Prerequisite enforcement strictness: hard block on enrollment, warn-and-allow, or registrar override? | Curriculum sprint scope. |

## Scoring

| Item | Risk if left alone | User value | Effort (1 eng) | Depends on | Blocked by |
|---|---|---|---|---|---|
| Authenticated E2E (seeded user + stored session in CI) | **High** — grading, requests, dashboards are unvalidated | Indirect, high | 4-5 days | None | None |
| Pagination on exams / assignments / learning / messaging / admissions | **High** — unbounded reads degrade and can time out as data grows | Medium | 4-5 days | usePagination (done) | None |
| Zod refactor of `requests.tsx`, `cms.tsx` | Medium — inconsistent validation, bad input reaches DB | Medium | 2-3 days | Schemas (written) | None |
| Fees UI (invoices, line items, balance, history) read-only | High — students can't see what they owe | **High** | 1.5-2 weeks | Fees schema (done) | None |
| Fees checkout | High if term billing is live | **High** | 1-1.5 weeks | Fees UI | D1 |
| Attendance UI (teacher roll-call, student summary) | High during an active term | **High** | 1.5-2 weeks | Attendance schema (done) | None |
| Curriculum: requirement-vs-completed progress | Medium — advising done manually | Medium-High | 1.5 weeks | `program_requirements` (done) | None |
| Prerequisite enforcement at enrollment | Medium-High — invalid enrollments are a data-integrity problem | Medium | 1 week | Progress view | D6 |
| Rooms & timetable + conflict detection | Medium — double-booking | Medium | 2-3 weeks | Rooms/offerings schema (done) | None |
| Transactional email | Low-Medium — in-app works | Medium | 3-5 days | Sender domain | D2 |
| Server-rendered PDFs | Low | Low-Medium | 1 week | — | D3 |
| Type cleanup (203 `any`) | Low | None directly | 3-5 days | — | D4 |
| Cross-exam violations overview | Low | Low | 2-3 days | — | D5 |

## Sprints

| Sprint | Items | Effort | 1 eng | 2 eng | Blocked by |
|---|---|---|---|---|---|
| S1 — Confidence & Scale | Authenticated E2E, pagination on 5 routes, Zod refactor of requests/cms | M | 2-2.5 weeks | 1-1.5 weeks | None |
| S2 — Money & Attendance | Fees read-only UI, attendance roll-call + student summary, then checkout | M-L | 3-4 weeks | 2 weeks | Checkout only: D1 |
| S3 — Curriculum & Timetable | Degree-progress view, prerequisite enforcement, room scheduling + conflicts | M-L | 4-5 weeks | 2.5-3 weeks | D6 |
| S4 — Operational Polish | Email, PDFs, violations overview, type cleanup | S-M | 2-3 weeks | 1-1.5 weeks | D2, D3, D4, D5 |

Total: **11-14 weeks with 1 engineer**, **7-8 weeks with 2**, since S2 and S3 parallelize
cleanly (different tables, different routes) once S1 has a green authenticated test suite.

## Launch MVP vs post-launch

**Launch MVP**
- Authenticated E2E green (otherwise grading and approvals ship unverified).
- Pagination on the five unbounded lists.
- Fees read-only UI — students must be able to see a balance even if they pay offline.
- Attendance UI — required the moment a term is running.
- Zod refactor (cheap, prevents bad data).

**Post-launch polish**
- Checkout (offline/manual payment recording covers launch if D1 is unresolved).
- Degree progress + prerequisite enforcement (registrar can advise manually short-term).
- Timetable UI (schedules can be maintained in the DB / spreadsheet at first).
- Email, server PDFs, violations overview, type cleanup.

## Recommendation

**If you have ~8 weeks (1 engineer):** S1 (weeks 1-2) → S2 without checkout (weeks 3-6) →
prerequisite enforcement only from S3 (weeks 7-8). Defer timetable and all of S4.

**If you have ~8 weeks (2 engineers):** both start with S1 split (one takes E2E, the other
pagination + Zod, ~1 week). Then engineer A does fees, engineer B does attendance (weeks 2-4).
Weeks 5-8: A does checkout once D1 lands, B does curriculum. Timetable and S4 post-launch.

**If you have ~16 weeks:** S1 → S2 (with checkout) → S3 → S4 in order, with email pulled
forward into S2 if D2 says email is required for admissions decisions.

**Do first regardless of timeline:** S1. Every later sprint touches grading, enrollment or
billing data, and right now there is no authenticated regression suite to catch a break.

## Technical notes

- Authenticated E2E: seed a fixed test user per role via a server-side seed script, sign in
  once in a Playwright global setup, save `storageState`, and reuse it across specs. Store the
  test credentials as CI secrets; keep the seed idempotent so reruns don't duplicate rows.
- Pagination: reuse `usePagination` + `Pagination` and convert each list to `.range()` with
  `{ count: "exact" }`, exactly as students/enrollments/administration already do.
- Fees: read-only pass is a query over `invoices` + `payment_records` with a computed balance;
  keep all money math in one server module so checkout later has a single source of truth.
- Attendance: roll-call writes `attendance_records` per `class_sessions` row; route writes
  through `auditedMutation` and add an optimistic toggle per student.
- Prerequisites: enforce in a server function on enrollment (not client-side only), so the
  rule holds no matter which surface calls it.
