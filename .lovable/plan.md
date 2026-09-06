# Plan: scholarships, library, alumni, surveys (plus offline reading)

Substitute eligibility (Phase 2 of leave and timetable) is finished and live. This plan covers the four modules you prioritised, in build order, with offline reading last.

Same rules as the rest of the platform: the database is the authority (access rules and triggers), nothing sensitive is duplicated into new tables, every decision that affects money or a record is written to the audit trail, and no readable ID numbers or health data anywhere.

## 1. Scholarships and fee waivers

What it does: records an award for a student and reduces what they owe, without anyone editing an invoice by hand.

- **Scholarship programmes** — name (Arabic/English), funder, kind (percentage of tuition, fixed amount, or full waiver), value, active period, number of seats.
- **Awards** — a student, a programme, a term, an amount, a status (proposed → approved → active → ended → revoked), who decided and when, plus a required reason on rejection or revocation.
- **Money link** — an approved award writes a waiver or discount line on that student's invoice for that term, using the existing fee categories (`waiver`, `scholarship`, `discount`). Invoice totals and balances continue to be recomputed by the existing triggers; nothing recalculates money in the app.
- **Who can do what** — finance staff and registry propose; finance approves; a student sees only their own awards on the fees page; nobody else sees another student's award.
- **Screens** — a Scholarships tab in administration (programmes, award queue, decisions) and a read-only "My scholarships" block on the student fees page.
- **Guards** — an award cannot exceed the tuition it applies to, a student cannot hold two overlapping awards on the same term unless finance records an explicit reason, revoking an award reverses its invoice line rather than deleting history.

## 2. Library

What it does: tracks titles, physical copies, and who has what.

- **Titles** — Arabic/English title, author, ISBN, subject, language, shelf location.
- **Copies** — one row per physical item with a barcode and a condition; a title with no copies cannot be borrowed.
- **Loans** — copy, borrower, borrowed date, due date, returned date, renewals count. Overdue is derived from the dates, never stored as a flag.
- **Rules** — per-role limits (students fewer copies and shorter periods than staff), renewals blocked once a copy is reserved or already overdue, borrowing blocked while a borrower has an overdue item.
- **Reservations** — a simple queue per title; the next person in line is notified when a copy comes back.
- **Who can do what** — library staff issue and take returns; everyone can search the catalogue; a borrower sees only their own loans.
- **Screens** — a Library section with catalogue search, a copy/loan desk for staff, and "My loans" for everyone else.
- **Notices** — due-soon and overdue reminders through the existing email queue, so they inherit retries and unsubscribes.

## 3. Alumni tracking

What it does: keeps in touch with graduates and reports on outcomes.

- **Alumni records** — created from an existing graduated student, never typed twice: graduation term, programme, award.
- **Employment history** — employer, role, sector, start/end, whether it relates to the field of study.
- **Contact preferences** — reachable channel and an explicit consent flag; no message is sent to a graduate who has not consented.
- **Outcome reporting** — employment rate by programme and graduation year, time-to-first-job, and field-relevance share, all derived on read.
- **Who can do what** — alumni relations staff and registry maintain records; a graduate can view and correct their own entry through the existing correction-request flow; nobody else sees an individual's employment.
- **Retention** — alumni records follow the approved retention table (graduate supporting records 6 years, awards permanent). Deletion refusals reuse the existing verbatim wording.

## 4. Surveys

What it does: course evaluations and staff questionnaires, answered anonymously where it matters.

- **Surveys** — title, audience (a course offering, a role, or everyone), open/close dates, and whether responses are anonymous.
- **Questions** — scale, single choice, multiple choice, and free text, ordered.
- **Responses** — one submission per person per survey. For anonymous surveys the answer rows carry no identity at all; a separate "has responded" marker keeps the one-per-person rule without linking answers to a name. That separation is the whole point and is enforced in the database, not in the screens.
- **Course evaluation** — a student sees an evaluation only for a course they are actually enrolled in, and only while it is open.
- **Results** — instructors and heads see aggregates only, and only once a minimum number of responses is reached, so small classes cannot be de-anonymised.
- **Screens** — a Surveys builder for staff, an "Open for you" list for respondents, and a results view with charts.

## 5. Offline reading (last, and deliberately limited)

Read-only, no offline writing — an offline queue that later fails against access rules or a full class would create false confidence.

- The app becomes installable, with an offline screen instead of a browser error.
- Already-viewed timetable, course content text, and announcements stay readable without a connection, with a visible "last updated" time.
- Anything that changes data is disabled while offline, with a plain explanation.

## Technical notes

- One migration per module: tables, GRANTs, row-level policies, and validation triggers together; seat counts, loan limits, and one-response-per-person enforced by triggers rather than app code.
- Server functions per module (`*.functions.ts` thin wrappers over `*.server.ts`), authorising the caller by role before any privileged read; existing `deny`/refusal-screen behaviour reused so a refused read never renders as an empty page.
- Money stays with the invoice engine: scholarships insert fee lines and let existing triggers recompute totals.
- Notices go through `email_outbox` and the notifications table already in use.
- Arabic and English strings for every new screen; logical CSS so right-to-left keeps working.
- Each module ships with tests for its rules (award caps, loan limits, anonymity separation, aggregate thresholds) and a section in the system bible.

## Build order

Scholarships → Library → Alumni → Surveys → offline reading. Each lands complete and reviewable on its own.
