# Hardening & Gaps: Prioritised Execution Plan

Before the plan: three items in the list are already partly built, so their scope shrinks. Verified in the code just now:

- **Correlation IDs already exist** (`src/lib/correlation.ts`, registered as global function middleware): one id per server call, attached as `x-correlation-id`, logged on failure, exposed to handlers and shown in the error UI. What is missing is that only *some* code paths stamp it into audit rows and none of it lands in a queryable store.
- **Alerting partly exists** (`src/lib/security-alerts.ts`): sliding-window threshold alerts, but only for security denials (media, realtime). Nothing watches error rate, empty-page/permission failures, or job health.
- **Messaging is not "one lookup function"**: `conversations` / `conversation_participants` / `messages` tables plus a working 1:1 inbox UI exist. The real gaps are teacher→class broadcast, announcement authoring, and office hours.

Everything else in the list is confirmed missing. National IDs are stored as plain text in `students.national_id`, `admissions.applicant_national_id`, `instructor_applications`, and `national_id_registry.national_id_normalized`.

---

## Phase 1 — National ID protection (highest severity)

Goal: no readable national ID at rest, and no readable national ID reaching any client that does not need it.

1. Enable `pgcrypto` in a dedicated `private` schema.
2. Add encrypted columns (`national_id_enc bytea`) next to each plaintext column, plus a keyed HMAC column for duplicate detection (`national_id_hash`), so `national_id_registry` uniqueness keeps working without storing the number.
3. Key material comes from a database setting backed by a project secret — never a literal in a migration or in client code.
4. Security-definer functions in `private`: `encrypt_national_id(text)`, `decrypt_national_id(bytea)`, `hash_national_id(text)`. Execute granted to `service_role` only.
5. Migrate existing rows, then drop the plaintext columns and the plaintext `national_id_normalized`.
6. Reads: replace direct selects with a server-side accessor that decrypts only for callers who are entitled (registry officers, the owner's own record, ID-card printing). Everything else gets a masked form (`•••••1234`).
7. Writes: intake, admissions CRM, and student edit paths hash + encrypt server-side.
8. GDPR erasure updates to null the encrypted column and delete the hash row.
9. Tests: encrypt/decrypt round-trip, duplicate detection through the hash, masked output for non-entitled roles, erasure leaves nothing recoverable.

## Phase 2 — Observability foundation

10. **Structured logging** — a small `src/lib/log.server.ts` emitting single-line JSON (`ts`, `level`, `event`, `correlation_id`, `user_id`, `route`, `duration_ms`, `error_code`). Replace free-form `console.error` in server code with it. Correlation id read from the existing middleware context.
11. **Log sink table** — `public.app_events` (service-role write only, officer read) fed by the logger for anything at `warn`/`error` plus sampled slow calls. Gives a queryable trail without an external vendor.
12. **Correlation id completeness** — stamp `correlation_id` on every `audit_log` row and on `app_events`, so a user-reported failure resolves to the session, the request and the write.
13. **Metrics** — `public.app_metrics` rollup (counter + histogram buckets, per minute) written from the same logger: error rate, server-function latency, enrollment volume, exam submissions, login failures. Surface it on the existing `/security-audit` (or a new Operations tab) as charts using the project chart colour order.
14. **Alerting, generalised** — reuse the `security-alerts` window/cooldown engine for the new metrics: error-rate spike, permission-denied spike (the empty-page failure mode), zero-throughput on a normally busy counter, job failure. Delivery through the existing email outbox to an operators list, plus an in-app notification for `super_admin`.
15. **Audit completeness check** — a scheduled reconciliation that compares `enrollments` (and grades, payments) against `audit_log` and reports orphan rows as an alert plus a row in `app_events`. Exposed read-only in the Operations tab.

## Phase 3 — Retention & scheduled jobs

16. Deploy the documented retention rules as real jobs: `pg_cron` schedules calling security-definer prune functions (rate-limit events, session fingerprints, expired exam attempts, stale notifications, orphaned media, GDPR erasure follow-through).
17. Every job writes a run record (`started_at`, `finished_at`, `rows_affected`, `status`) so Phase 2 alerting can fire on a job that stops running or fails.
18. Operations tab shows last run, duration and outcome per job.

## Phase 4 — Teacher-facing tools

19. **Announcements** — a real authoring surface: `announcements` table (course or cohort scoped, title/body bilingual, publish window, author), teacher composer with preview, fan-out into `notifications` for the audience, student list view. Replaces the "notifications filtered by link" convention.
20. **Teacher→class messaging** — extend the existing thread system rather than building a second one: allow a teacher to open a thread with one student or to broadcast to a course roster (creating per-student threads so replies stay private). Keeps RLS on `conversation_participants` as the boundary.
21. **Office hours / meeting booking** — copy the admissions interview-slot pattern (`interview_slots` + booking guard in `self-service-guards.ts`): teacher publishes recurring slots, students book one, both get a notification and a calendar entry, cancellation window enforced by trigger.
22. **Teacher self-service** — teaching-load summary (assigned offerings, contact hours, enrolled counts), leave requests routed through the existing `requests`/approval workflow with a new request type, and a read-only contract/appointment view.

## Phase 5 — Deferred

23. **Trainer role** — leave as-is. It stays a permission alias to `teacher` until the training-centre phase is on the table; no dedicated workflow is worth building before the domain exists.

---

## Technical notes

- All new tables in `public` get `GRANT`s in the same migration, RLS enabled, and role-scoped policies; `app_events`, `app_metrics` and job-run tables are service-role write / officer read only.
- Encryption and decryption never happen in the browser; helper functions are `security definer` with `search_path = public` and execute revoked from `authenticated`.
- New server logic uses `createServerFn` with `requireSupabaseAuth`; scheduled work uses `pg_cron` against security-definer SQL functions, with `/api/public/*` routes only where an external caller is genuinely needed (signature-verified).
- Charts and screens reuse the existing OKLCH tokens in `src/styles.css`; no new hex values. Arabic-first RTL with logical start/end properties.
- Every phase ships with Arabic and English i18n keys and unit tests for the pure logic (masking, alert windows, retention cutoffs, completeness diffing).

## Suggested sequencing

Phase 1 alone is a shippable increment and should go first. Phases 2 and 3 are best done together (the jobs need the logging and alerting to be observable). Phase 4 is independent of 1–3 and can be split per feature if you want teacher tools sooner.
