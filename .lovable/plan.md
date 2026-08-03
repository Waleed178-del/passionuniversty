# Prioritized Roadmap (planning pass only)

Deliverable of this pass: a single new document `ROADMAP.md` at the repo root. No application code changes.

## Step 1 — Verification notes (where reality differs from the audit)

Spot-checked against the codebase; the audit is broadly accurate, with these corrections:

- `recordAudit` exists in `src/lib/admin.functions.ts` and is referenced nowhere else in `src/` — confirms audit logging is a systemic pattern gap, not scattered partial coverage.
- MFA is cosmetic: `profiles.mfa_enabled` is only a toggle in `/settings`; `exams.tsx` sets `mfa_verified: !exam.requires_mfa` when an attempt starts, so an exam marked "requires MFA" starts with `mfa_verified = false` and nothing ever challenges or blocks it. `locked` is set on submit/lock but enforces nothing client- or server-side. `biometric_verified` is written once as `false` and never used. This is worse than absent — it reads as protection that does not exist.
- No auth recovery flows exist: no `resetPasswordForEmail`, `signInWithOtp`, or `verifyOtp` calls anywhere.
- Dependencies for several "missing" items are already installed: `react-hook-form` + `@hookform/resolvers` + `zod` (forms), `cmdk` (command palette), `input-otp` (TOTP entry), `components/ui/skeleton.tsx` and `components/ui/form.tsx` exist but are essentially unused in routes. These items are wiring work, not greenfield.
- `.limit(500)` appears in only four routes (`students`, `messaging`, `enrollments`, `administration`), so pagination is narrower than "most lists".
- `src/routes/news.tsx` does reference `cms_pages`; the other public routes (`about`, `faqs`, `accreditations`, `admissions-info`, `programs-info`) are hardcoded. CMS wiring is partial, not zero.
- Error boundary: only `src/routes/__root.tsx` has one — confirmed.
- `/ai` and `/assistant` both exist as separate routes — confirmed duplicate surface.

## Step 2/3 — Phases

Effort: S (<1 day) · M (1–3 days) · L (~1 week) · XL (multi-week).

### Phase 0 — Minimal safety net (pull forward)
| Item | Risk / value | Effort | Depends on / blocks |
|---|---|---|---|
| Vitest + a handful of unit tests on grading, RLS-sensitive helpers | Without tests, every later security refactor is a blind change | S | Blocks safe refactors in P1–P3 |
| Playwright smoke suite over key routes | Catches regressions across 20+ routes cheaply | M | Decision: testing framework/CI |
| Leaf-route error boundaries + shared skeleton/empty-state primitives | One failing query currently blanks the app shell | S | Reused by every later phase |

### Phase 1 — Security & trust foundations
| Item | Risk / value | Effort | Depends on / blocks |
|---|---|---|---|
| Real TOTP MFA (enroll, QR, verify, recovery codes) | Highest risk item: fields imply protection today | L | Blocks exam MFA challenge |
| Enforce MFA at login and before exam start; make `locked` actually gate attempts server-side | Academic integrity; removes false sense of security | M | Blocked by TOTP |
| Remove or clearly mark `biometric_verified` until a real flow exists | Misleading security surface | S | — |
| Forgot-password, email verification, magic link | Blocks real onboarding; users can be locked out permanently | M | — |
| Audit-logging infrastructure: one mutation wrapper that records actor/table/row/diff, plus rollout across CRUD, plus a lint rule | Compliance and dispute resolution on grades/admissions; systemic, not per-table | L | Wrapper first, then broad rollout |
| Rate limiting on auth endpoints and uploads | Brute force / storage abuse | M | Reuse existing AI limiter pattern |
| Centralized sanitization for CMS/rich text | Stored XSS on public pages | S | Blocks CMS-driven public routes |

### Phase 2 — Exam integrity & grading correctness
| Item | Risk / value | Effort | Depends on / blocks |
|---|---|---|---|
| Proctoring flow (focus/visibility heuristics, attempt lock, tab-leave events) | Exam integrity | L | Decision: proctoring strictness; blocked by MFA |
| Essay/free-text grading queue | Staff currently cannot grade efficiently; blocks results | M | — |
| Explicit publish/hide for `exam_results` | Premature grade disclosure is unrecoverable | S | — |
| Exam assembly from question bank (randomization, sections) | Reduces cheating; high staff value | M | — |
| Grade book model: weighted categories + grade-book view | Current one-grade-per-enrollment cannot express real policy | L | Needs curriculum/weighting decision; blocks accurate transcripts |

### Phase 3 — Blocking data domains + core journeys
| Item | Risk / value | Effort | Depends on / blocks |
|---|---|---|---|
| Fees / invoices / payments schema | Prerequisite; e-payments cannot start without it | M | Blocks payments UI |
| Attendance schema | Prerequisite for attendance UI/reporting | S | Blocks attendance tracking |
| Course prerequisites / curriculum schema | Prerequisite for weighting, plan-of-study, validation | M | Blocks grade weighting, enrollment validation |
| Rooms / timetable schema | Prerequisite for schedule & calendar | M | Blocks timetable UI |
| Student detail view: profile, document checklist, status timeline | Core staff journey; `/students` is directory-only | L | — |
| Student-initiated transcript request | Core student journey (staff-only today) | M | Requests module |
| Staff upload of fulfilled documents back onto a request | Closes the request loop | S | — |
| Configurable multi-stage approval chain for `current_stage` | Field exists, workflow does not | L | — |
| Real-time for notifications, requests, admissions, grading | Stale approval queues cause duplicate/missed action | M | Reuse messaging realtime pattern |
| Dashboard: real KPIs, pending approvals, activity feed, role-based widgets | First screen after login is a stub | L | Benefits from audit log + realtime |

### Phase 4 — Module completeness
| Item | Risk / value | Effort | Depends on / blocks |
|---|---|---|---|
| Course overview page (syllabus, instructors, roster) | Core LMS journey | M | — |
| Timetable / calendar UI | High value | L | Rooms schema |
| Attendance tracking + reporting | Compliance in many programs | M | Attendance schema |
| E-payments (invoices UI + gateway) | Revenue path | L | Fees schema; provider decision |
| SLA tracking & escalation for requests | Service quality | M | SLA policy decision |
| Public routes driven from CMS + publish-news flow | Content edits currently need a code change | M | Sanitization |
| Email delivery for notifications | In-app-only notifications get missed | M | — |
| Admissions: interviews, application-time document upload, conditional offers | Completes admissions funnel | L | Student detail view |
| CSV/Excel bulk import (students, courses, enrollments) | Onboarding at scale; convenience, not integrity | M | — |
| Resolve `/ai` vs `/assistant`; add admin `ai_usage`/credit view | Duplicate surface confuses users; spend blindness | S | Retire-vs-keep decision |

### Phase 5 — UX polish & ops hardening
| Item | Risk / value | Effort | Depends on / blocks |
|---|---|---|---|
| Global search / command palette (`cmdk` already installed) | Navigation speed across many modules | M | — |
| Breadcrumbs | Orientation | S | — |
| Skeletons + consistent empty states everywhere | Perceived quality | M | P0 primitives |
| Real pagination in the four `.limit(500)` lists | Correctness at scale | M | — |
| Responsive/wide-table handling | Mobile usability | M | — |
| CSV/PDF export for rosters, grades, requests | Staff workflows | M | — |
| Zod + `react-hook-form` migration for forms | Validation consistency; deps already present | L | — |
| Optimistic updates for common mutations | Snappiness | M | — |
| CI/CD pipeline | Ship confidence | M | CI provider decision |
| Onboarding / guided tour | Nice-to-have | M | — |
| Service worker / offline | Lowest priority | L | — |

### Deferred (net-new domains, nothing earlier blocked on them)
Scholarships · library / learning resources · alumni tracking · surveys & evaluations · outcome-based grading.

## Step 4 — Decisions needed (not answered here)
1. Payment gateway/provider for e-payments.
2. SLA policy: what counts as a breach, what escalation does, per request type.
3. Retire `/ai` or keep it as a fallback to `/assistant`.
4. Testing framework and CI provider.
5. Proctoring strictness: lockdown-style vs. lighter heuristics.
6. Net-new schema migration strategy: all domains up front vs. incrementally per feature.
7. Grade-weighting/curriculum model shape (drives Phase 2 grade book and Phase 3 prerequisites).

## Execution note
Execution should proceed one phase at a time, with a check-in and re-scoping before starting the next — each phase's findings will change the estimates in the phases after it, and several items are blocked on the decisions above. This pass ends at the plan: the only file produced is `ROADMAP.md`.
