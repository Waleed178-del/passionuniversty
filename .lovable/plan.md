# Slice 4 — Student Services

Extends the existing requests engine (stage definitions, history, notifications) rather than replacing it. Nothing existing is dropped.

## Conflict check (done before planning)

- A stage-driven request workflow already exists (`requests`, `request_stage_definitions`, `request_history`, `request_payments`) with role-gated stage advancement. Slice 4 therefore adds a **transition ledger + support tickets + ID cards**, and does not rebuild the engine.
- The plan spec mentions AWS SQS / headless-browser PDF workers. Our runtime has no headless browser, so bulk ID export uses the existing `pdf-lib` generator driven by a `print_jobs` queue, processed in bounded batches. Same async contract, supported runtime.
- Custom JWT claims are unavailable on this hosting, so authorization keeps using role checks in the database (already the case for every other slice).

## 1. Core features

1. **Support tickets** — student-opened conversations with a category (technical, academic, financial, other), priority, threaded replies, assignment to a staff queue, and open/answered/resolved/closed states.
2. **Service requests (FSM hardening)** — legal-transition table enforced in the database; illegal transitions rejected even if the API is bypassed. Adds two new request types: scholarship/discount (Mufadala) and grade appeal, each with its own stage chain and SLA.
3. **Student notifications** — every ticket reply, request transition, and ID-card readiness writes a notification row plus a queued bilingual email, surfaced in the existing `/notifications` inbox with unread counts and per-source filtering.
4. **Student ID card** — print-exact CR80 card (85.6mm x 53.98mm) with photo, program, student number and QR payload; single-student print from the browser, bulk export via async job.

## 2. Database changes (one migration, RLS + GRANTs per table)

| Object | Purpose |
| --- | --- |
| `support_ticket_status` enum | `open`, `awaiting_student`, `answered`, `resolved`, `closed` |
| `support_ticket_category` enum | `technical`, `academic`, `financial`, `other` |
| `support_tickets` | requester, category, priority, subject, status, assigned_to, last_activity_at |
| `support_ticket_messages` | ticket_id, author_id, body, internal_note flag, attachments path |
| `request_transitions` | `request_type`, `from_status`, `to_status`, `allowed_roles[]` — the legal-move ledger |
| `print_jobs` | kind (`id_card`), status (`pending`/`processing`/`done`/`failed`), params jsonb, output path, requested_by |
| `student_id_cards` | student_id, card_number, issued_at, expires_at, revoked_at, photo media reference |

Also:
- Seed `request_stage_definitions` rows for the two new request types, and seed `request_transitions` for all existing types.
- `public.assert_request_transition()` trigger on `requests` rejects any status move absent from `request_transitions` (service role exempt).
- `public.claim_print_job()` RPC using `pg_try_advisory_xact_lock` so two workers never claim the same job.
- Ticket triggers keep `last_activity_at` fresh and insert the notification row atomically with the reply.

RLS summary in plain language: a student sees and writes only their own tickets and messages (never internal notes), staff in the ticket's queue role see all tickets and can reply or reassign, only super admin can delete. ID cards and print jobs are readable by their owner student and by student affairs; only student affairs and super admin can issue, revoke, or queue exports.

## 3. Routes

Authenticated (under `src/routes/_authenticated/`):

| Route | Audience | Contents |
| --- | --- | --- |
| `/support` | all signed-in | ticket list, new-ticket form, thread view with replies |
| `/support/$ticketId` | owner + staff queue | full thread, status control, internal notes (staff only) |
| `/administration` (new tab) | student affairs, super admin | ticket triage queue, SLA breaches, reassignment |
| `/requests` (extended) | existing | new types selectable; transitions filtered to legal moves only |
| `/notifications` (extended) | existing | source filter, mark-all-read, ticket deep links |
| `/students/$studentId` (extended) | student affairs | issue/revoke ID card, print single card |
| `/id-card` | student | own printable card |
| `/administration` → ID cards panel | student affairs | bulk export, job progress, download when ready |

Public: no new public pages. Support intake stays authenticated so tickets are always attributable; the existing public `/contact` page remains the unauthenticated channel.

Server route: `src/routes/api/public/print-jobs/run.ts` — cron/webhook worker endpoint, HMAC-verified, claims and processes pending print jobs in bounded batches.

## 4. Technical notes

- Server logic in `src/lib/support.server.ts`, `src/lib/id-cards.server.ts`, `src/lib/print-jobs.server.ts`, exposed through matching `*.functions.ts` thin wrappers; Zod validators on every input.
- Pure FSM helper `src/lib/request-fsm.ts` mirrors `request_transitions` so the UI can disable illegal actions; the database remains the authority. Unit-tested.
- `StudentIdCard.tsx` uses `@media print` with exact CR80 sizing and logical CSS properties only; all copy bilingual with RTL mirroring.
- Bulk export reuses `src/lib/pdf-docs.server.ts` (`pdf-lib`) — no headless browser, no event-loop blocking; jobs process in batches with progress written back to `print_jobs`.
- Idempotency: ticket creation and print-job enqueue accept a client idempotency key and return the existing row on replay.
- Tests: FSM legality matrix, ticket RLS-shape assertions, ID-card number generation, plus an E2E pass for open ticket → staff reply → resolve.

## Verification

Typecheck, full unit suite, and E2E ticket flow must pass; migration re-checked for GRANTs on every new table before submission.
