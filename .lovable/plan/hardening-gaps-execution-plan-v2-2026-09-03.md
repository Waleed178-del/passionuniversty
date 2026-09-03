# Hardening & Gaps — Execution Plan v2

Supersedes v1. Changes from v1: an explicit threat model and scope boundary, a data classification register, corrected `search_path` handling, key rotation, decrypt auditing, a reversible migration sequence, a workable correlation-id mechanism, DB-backed alert state, batched/partitioned retention, and race-safe booking.

---

## 0. Scope and threat model

State this before any code, because the design of Phase 1 depends entirely on which threat it is meant to stop.

**In scope — what encryption here actually defends against:**


| Threat                                                             | Defended?                               | By what                                        |
| ------------------------------------------------------------------ | --------------------------------------- | ---------------------------------------------- |
| Leaked `anon` key / RLS policy bug exposing a table to the browser | Yes                                     | Ciphertext in the column; no key in the client |
| Over-broad role (e.g. a clerk with table read) seeing raw IDs      | Yes                                     | Server-side accessor + entitlement check       |
| Stolen database dump or storage snapshot                           | Yes, if the key is not also in the dump | Key held outside the database                  |
| Insider with `service_role` credentials                            | **No**                                  | Mitigated only by decrypt audit logging        |
| Compromised application server                                     | **No**                                  | Out of scope; accept and document              |
| Postgres superuser / platform operator                             | **No**                                  | Out of scope; accept and document              |


**Out of scope for this plan (recorded, not solved):** field-level encryption for grades, payments, phone numbers, addresses and dates of birth; hardware key custody; SIEM export; penetration testing. Phase 1 protects the single highest- severity identifier only. That is a deliberate priority call, not an oversight — the register below names what remains unprotected.

### 0.1 Data classification register (new — v1 had none)


| Field                                           | Class        | Treatment now                                      | Later                         |
| ----------------------------------------------- | ------------ | -------------------------------------------------- | ----------------------------- |
| `national_id` (all four tables)                 | Restricted   | Encrypted + HMAC (Phase 1)                         | —                             |
| Date of birth, address, phone                   | Confidential | RLS + audit only                                   | Consider Phase 6              |
| Grades, exam attempts                           | Confidential | RLS + audit only                                   | —                             |
| Payment records                                 | Confidential | RLS + audit; no card data stored                   | Verify with providers         |
| Health/accessibility accommodations, if present | Restricted   | **Audit whether this exists before Phase 1 ships** | Encrypt with the same helpers |
| Names, emails, student numbers                  | Internal     | RLS                                                | —                             |


Action item: confirm no accommodation/medical field exists anywhere in the schema. If one does, it joins Phase 1 scope.

---

## Verified starting state

Unchanged from v1 and still correct:

- **Correlation IDs exist** (`src/lib/correlation.ts`, global function middleware): one id per server call, `x-correlation-id`, logged on failure, surfaced in the error UI. Missing: consistent propagation into audit rows, and a queryable store.
- **Alerting partly exists** (`src/lib/security-alerts.ts`): sliding-window thresholds, security denials only (media, realtime). Nothing on error rate, permission-denied spikes, or job health. **New finding to verify before Phase 2:** if this engine holds its windows and cooldowns in process memory, it does not survive multi-instance or serverless deployment — thresholds never trip on a single instance and cooldowns duplicate. Confirm this; it changes the Phase 3 design (see §3.4).
- **Messaging exists** as `conversations` / `conversation_participants` / `messages` plus a working 1:1 inbox. Gaps: teacher→class broadcast, announcement authoring, office hours.

Plaintext national IDs confirmed in `students.national_id`, `admissions.applicant_national_id`, `instructor_applications`, and `national_id_registry.national_id_normalized`.

**Additional plaintext locations v1 missed — these must be enumerated before Phase 1 step 5:**

1. `audit_log` `old_data` / `new_data` JSONB payloads from every past write to those columns.
2. Any generated PDFs, CSV exports or ID-card artefacts in storage buckets.
3. Email outbox bodies (admissions correspondence).
4. Database backups and PITR/WAL retention — plaintext persists there until the retention window rolls over. This is unavoidable; record the date on which the last plaintext-bearing backup expires.

---

## Phase 1 — National ID protection

Goal: no readable national ID at rest in live tables, and none reaching a client that is not entitled to it.

### 1.1 Key custody

Do **not** put the key in a database GUC (`ALTER DATABASE ... SET app.key = ...`). A custom GUC set that way is readable by any role that can connect and run `current_setting`, and it travels in `pg_db_role_setting`. That defeats the dump scenario in §0.

Two acceptable options — pick one and record the choice:


| Option                          | Key lives in                       | Pro                                                      | Con                                                                                            |
| ------------------------------- | ---------------------------------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| **A. Supabase Vault**           | Vault, root key outside the DB     | Crypto stays in SQL; simplest migration                  | Verify what your project version of Vault actually uses; behaviour has changed across releases |
| **B. Application-layer crypto** | Server env secret, never in the DB | Strongest against a DB dump; standard AEAD (AES-256-GCM) | Bulk backfill and any SQL-side re-encryption must run through the app                          |


Recommendation: **B** for a greenfield column, because AES-GCM gives authenticated encryption with associated data, which lets you bind ciphertext to the row (see 1.3). Choose A only if you need SQL-side decryption for reporting.

Two **separate** keys are required: one for encryption, one for the HMAC. Never derive one from the other by truncation.

### 1.2 Normalisation must be frozen first

The HMAC is only useful if the same ID always normalises to the same string. Before writing any hash, pin and unit-test the normaliser:

- Arabic-Indic digits (`٠١٢٣٤٥٦٧٨٩`) and Extended Arabic-Indic (`۰۱۲۳`) → ASCII.
- Strip all whitespace, hyphens, and Unicode direction marks (`U+200E/F`, `U+061C`).
- Preserve leading zeros. Do not trim to a fixed length.
- Reject anything that is not the expected digit count after normalisation.

Changing this function later invalidates every stored hash and requires a full re-hash migration. Version it: `normalize_national_id_v1`.

### 1.3 Schema

Per table holding an ID:

```sql
alter table public.students
  add column national_id_enc    bytea,        -- ciphertext
  add column national_id_hash   bytea,        -- HMAC-SHA256(key_hmac, normalized)
  add column national_id_last4  text,         -- for masking without decryption
  add column national_id_keyver smallint not null default 1;

create unique index students_national_id_hash_uq
  on public.students (national_id_hash)
  where national_id_hash is not null;

```

- `national_id_last4` exists so list views can render `•••••1234` **without decrypting every row**. v1 specified the masked form but not its source; deriving it from decryption means every roster page performs N decrypts and N audit entries. Note the trade-off: last-4 plus a birthdate is partially re-identifying. Accept it or mask to last-2.
- `national_id_keyver` is the rotation hook. v1 had no rotation story at all.
- If using option A (SQL-side pgcrypto), also bind ciphertext to its row. Plain `pgp_sym_encrypt` output can be copied from one row to another by anyone with write access. Under option B, pass `student_id` as AES-GCM associated data; under option A, store `hmac(key_hmac, id_text || national_id_enc)` as a tamper check.

### 1.4 SQL helper functions (option A only)

```sql
create schema if not exists private;
create extension if not exists pgcrypto with schema private;

create or replace function private.hash_national_id(p_id text)
returns bytea
language plpgsql
security definer
set search_path = ''          -- NOT 'public'
as $$ ... $$;

```

**Correction to v1:** the technical notes specified `security definer ... set search_path = public`, while placing `pgcrypto` in `private`. Those two are incompatible — the function cannot resolve `pgp_sym_encrypt` and will fail at runtime. Use `search_path = ''` and fully qualify every identifier (`private.pgp_sym_encrypt`, `public.students`). This is also the stronger hardening: an empty search path cannot be shadowed.

Grants: `revoke all ... from public, anon, authenticated;` `grant execute ... to service_role;`

### 1.5 Access control and decrypt auditing

- Entitlement is a **permission**, not a hardcoded role list: `national_id.read_full`, granted to registry officers. The record owner reading their own ID is a separate rule. ID-card printing gets a short-lived, single-use token scoped to one student rather than the general permission.
- **Every decrypt writes a row** to `public.national_id_access_log` (`actor_id`, `subject_id`, `purpose`, `correlation_id`, `at`). v1 had no accountability layer over decryption, which is the part an auditor will ask about first. Service-role write, officer read, never deletable by the app.
- Bulk decrypt (more than N subjects in one request) requires an explicit `purpose` string and raises a Phase 3 alert.

### 1.6 Search regression — acknowledge and solve

Encryption removes `LIKE '%1234%'` lookup on national ID. Registry staff almost certainly use partial search today. Confirm this with them before shipping.

Supported after Phase 1:

- **Exact match** — normalise the query, HMAC it, look up the unique index. Fast.
- **Last-4 match** — index `national_id_last4`, then narrow by name/DOB.
- **Substring match** — not supported. If it is genuinely required, that is a scope change, not a bug fix; blind-index n-grams leak enough to be worse than the plaintext you removed.

### 1.7 Migration sequence (v1's step 5 was not reversible)

v1 said "migrate existing rows, then drop the plaintext columns" in one step. Do this instead — each step independently revertible:

1. Ship columns (nullable) — no behaviour change.
2. Ship **dual-write**: every write path writes plaintext *and* enc/hash/last4. Reads still use plaintext. Deploy, soak.
3. Backfill in batches of ~5k with a bounded loop; log progress; resumable.
4. **Verify**: row counts match, 100% round-trip on a sample, hash uniqueness matches the plaintext uniqueness set exactly. Any mismatch stops the phase.
5. Ship **read switch** to the server-side accessor. Plaintext still present. Soak for one full business cycle (at least one enrollment or admissions run).
6. Revoke column-level `SELECT` on the plaintext columns from all roles. This is the reversible dress rehearsal for dropping them.
7. Scrub `audit_log` JSONB payloads and regenerate/purge affected exports.
8. **Only then** drop the plaintext columns and `national_id_normalized`, after a verified backup and with a written note of the PITR window during which plaintext remains recoverable.

### 1.8 Erasure — v1 treated it as unconditional

Nulling `national_id_enc` and deleting the hash row is correct **when erasure is lawful**. It often is not: an enrolled or graduated student's record is normally under a statutory retention obligation, and the national ID may be the key that makes a degree verifiable. Required before implementation:

- A retention/erasure matrix by subject state (applicant rejected, applicant withdrawn, enrolled, graduated, dismissed) with the retention period for each.
- Erasure requests that conflict with retention get a documented refusal path, not a silent no-op.
- Crypto-shredding (destroying the per-subject key) is *not* available in this design, since there is one key per version, not per subject. Erasure means the column is nulled; state that plainly rather than implying stronger guarantees.

### 1.9 Key rotation (absent from v1)

Procedure, written and rehearsed once in staging before Phase 1 closes: add key version 2 → new writes use v2 → background job re-encrypts v1 rows in batches → `national_id_keyver` tracks progress → retire v1 when the count reaches zero. Rotating the HMAC key is more expensive (it invalidates the unique index) and requires an index rebuild; document that it is a planned outage, not a background task.

### 1.10 Acceptance criteria

- Zero rows in any live table with a readable national ID.
- Round-trip test passes; duplicate detection passes on a set including Arabic-Indic and whitespace-variant inputs.
- A non-entitled role receives the masked form and never triggers a decrypt.
- Every decrypt in the test run appears in `national_id_access_log`.
- Roster page render time regression under 10%.

---

## Phase 2 — Observability foundation

### 2.1 Structured logging

`src/lib/log.server.ts`, single-line JSON: `ts`, `level`, `event`, `correlation_id`, `user_id`, `route`, `duration_ms`, `error_code`. Replace free-form `console.error` in server code.

**Added: a redaction layer.** Without it Phase 2 undoes Phase 1 — an error object carrying a request body will happily log the national ID you just encrypted. Maintain a deny-list of field names (`national_id`, `national_id_enc`, `password`, `token`, `authorization`, `otp`) applied recursively before serialisation, plus a regex tripwire for bare digit strings of ID length. Unit-test it.

### 2.2 Log sink

`public.app_events` — service-role write, officer read — fed at `warn`/`error` plus sampled slow calls.

Constraints v1 omitted:

- **Never block the response.** Fire-and-forget with a bounded in-memory queue and a hard timeout; drop on overflow and count the drops. If the database is the thing failing, the logger must not turn one failure into two.
- **Always mirror to stdout** so a DB outage still leaves a trail.
- **Partition by day** from the start. Retention is a partition drop, not a `DELETE` over millions of rows.
- Retention for `app_events` and `app_metrics` belongs in Phase 3's job list. v1's retention list omitted the two tables most likely to grow without bound.

### 2.3 Correlation id completeness — v1 stated the goal, not the mechanism

If audit rows are written by database triggers, the trigger has no access to the HTTP correlation id. And with `supabase-js`, every PostgREST call is its own transaction, so a `set_config(..., true)` issued in a previous call does not carry over. This is the part of v1 most likely to fail in implementation.


| Approach                               | How                                                                                                                                                                  | Verdict                                                                                                                              |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| PostgREST request header               | Build a per-request Supabase client with `x-correlation-id` in global headers; trigger reads `current_setting('request.headers', true)::json ->> 'x-correlation-id'` | **Preferred** — no code change at call sites, works for trigger-written rows. Verify the GUC is populated in your PostgREST version. |
| RPC wrapper                            | Mutations go through a SQL function taking `p_correlation_id`; the function calls `set_config('app.correlation_id', p_correlation_id, true)` before the DML          | Correct and explicit, but requires wrapping every mutation                                                                           |
| Write audit rows from the server layer | Drop the triggers, call `recordAudit` explicitly                                                                                                                     | Simplest, but loses the guarantee that direct SQL writes are audited                                                                 |


Pick one. Add `audit_log.correlation_id` and `app_events.correlation_id` with a `null` fallback so partial coverage is visible rather than silently absent.

### 2.4 Metrics

`public.app_metrics` — counters and fixed histogram buckets, per minute.

**Correction to v1:** do not write with `insert ... on conflict (metric, bucket) do update set count = count + 1`. Every concurrent request targeting the same metric-minute contends on one row; under load this serialises the application. Instead: append raw increment rows keyed by `(metric, minute, instance_id)`, and roll them up in the Phase 3 scheduled job. Bucket boundaries are fixed at design time and never recomputed.

Metrics: error rate, server-function latency (p50/p95/p99), enrollment volume, exam submissions, login failures, decrypt count, job durations.

Surface on a new **Operations** tab (not `/security-audit`, which has a different audience) using the existing OKLCH chart tokens, with a bounded default window (24h) and an index on `(metric, minute)`.

### 2.5 Audit completeness check

Reconcile `enrollments`, `grades` and `payments` against `audit_log`.

Added constraint: **define an audit-coverage start date.** Rows created before the audit trigger existed will otherwise appear as orphans and produce a permanent false-positive backlog that trains everyone to ignore the alert. Store the cutoff as configuration and compare only rows after it.

### 2.6 The empty-page failure mode is partly a UI bug

v1 treats permission-denied spikes purely as an alerting problem. Alerting tells *you* something broke; it does not help the student staring at a blank list. Add: server functions distinguish "empty result" from "denied", and the UI renders an explicit denied state with the correlation id. This fixes the class of bug, where alerting only detects it.

---

## Phase 3 — Scheduled jobs, retention, and alert evaluation

Alerting moved here from Phase 2, because it depends on the job runner.

### 3.1 Job framework first

Before any individual job: a `public.job_runs` table (`job_name`, `started_at`, `finished_at`, `rows_affected`, `status`, `error`, `correlation_id`) and a single wrapper function every job calls. Requirements v1 omitted:

- **Overlap protection** via `pg_try_advisory_lock(hashtext(job_name))`. A prune that runs longer than its interval must not stack.
- **Batching.** Deletes run as bounded loops (`delete ... where ctid in (select ctid ... limit 5000)`) with a time budget, not one statement over millions of rows. Long deletes hold locks and bloat tables.
- **Partition drop where possible** — for `app_events`, rate-limit events and session fingerprints, drop yesterday's partition instead of deleting rows.

### 3.2 Jobs

`pg_cron` → `security definer` functions with `search_path = ''`: rate-limit events, session fingerprints, expired exam attempts, stale notifications, orphaned media, GDPR erasure follow-through, `app_events` **and** `app_metrics` **retention**, **metric rollup** (§2.4), **key re-encryption** (§1.9), **alert evaluation** (§3.4).

### 3.3 Dead-man switch

"Job failed" and "job stopped running" are different failure modes and v1 only covers the first. A meta-job checks that every registered job has a `job_runs` row within its expected interval × 2, and alerts if not.

### 3.4 Alerting, rebuilt rather than reused

If §"Verified starting state" confirms the existing engine is in-process, do not generalise it — replicating in-memory windows across instances is how alerting quietly stops working. Move evaluation into a scheduled job reading `app_metrics`, with window state, cooldown state and last-fired timestamps in a `public.alert_state` table. Migrate the existing security-denial alerts onto the same engine so there is one alerting path, not two.

Rules:


| Alert                     | Condition                            | Note                                                                                                                                  |
| ------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| Error-rate spike          | errors/min > baseline × k, min floor | Floor prevents 1→3 errors paging you                                                                                                  |
| Permission-denied spike   | denials/min above threshold          | The empty-page detector                                                                                                               |
| Zero throughput           | counter at 0 for N minutes           | **Only within declared active windows** — enrollment and exams are seasonal and bursty; a naive rule pages at 03:00 during term break |
| Job failure / job missing | from `job_runs`                      | §3.3                                                                                                                                  |
| Bulk decrypt              | > N subjects in one request          | From §1.5                                                                                                                             |


Delivery: existing email outbox to an operators list, plus in-app notification for `super_admin`. **Define who the operators are** — v1 references an operators list that does not exist. One named person minimum, or the alerts go nowhere.

---

## Phase 4 — Teacher-facing tools

**Sequencing correction:** v1 says Phase 4 is independent of 1–3. It is not. Announcement publish windows (item 19) and slot generation (item 21) both need the scheduler from Phase 3. Either take the Phase 3 job framework first, or ship announcements without scheduled publishing.

### 4.1 Announcements

`announcements` table: course- or cohort-scoped, bilingual title/body, publish window, author, `reply_allowed`. Teacher composer with preview; student list view. Replaces the "notifications filtered by link" convention.

Decide explicitly: **fan-out at publish time or resolve at read time?** Publish-time fan-out into `notifications` is simple but a student who enrolls the next day never sees the announcement. Recommendation: store the announcement once, resolve visibility at read time by audience query, and fan out *notifications only* (not content) at publish, with a "new since your enrollment" backfill on first view.

### 4.2 Teacher→class messaging

v1 proposes per-student threads on broadcast. For a 400-student roster that is 400 `conversations` and 800 `conversation_participants` rows per broadcast, and the teacher's inbox becomes unusable after two sends.

Instead: a `broadcasts` parent record; per-student threads are created **lazily on first reply**, not at send time. The teacher UI groups replies under the broadcast. Replies can be disabled per broadcast. RLS boundary stays on `conversation_participants`.

### 4.3 Office hours / booking

Follow the `interview_slots` pattern, with one correction: **an application-level guard in** `self-service-guards.ts` **does not prevent double booking.** Two students clicking simultaneously both pass the check and both insert. Enforce in the database:

```sql
create unique index office_hour_bookings_slot_uq
  on public.office_hour_bookings (slot_id)
  where status = 'booked';

```

Handle the unique-violation as a friendly "just taken" message. Keep the TS guard for UX, not correctness. Store `timestamptz`, materialise recurring slots via the Phase 3 job with a rolling horizon, enforce the cancellation window by trigger.

### 4.4 Teacher self-service

Teaching-load summary (assigned offerings, contact hours, enrolled counts); read-only contract/appointment view; leave requests through the existing `requests` workflow with a new type.

Unresolved dependency v1 skipped: **an approved leave has downstream effects** — who approves (department head? HR?), and what happens to the sessions scheduled during the leave (cancelled, substituted, ignored?). Answer both before building, or ship the leave request as a record-only workflow with no schedule integration and say so.

---

## Phase 5 — Deferred

**Trainer role** stays a permission alias to `teacher` until the training-centre phase exists. One guard: audit that no RLS policy or UI branch tests `role = 'teacher'` by string equality in a way that would silently deny a trainer. An alias that fails closed in three screens is worse than no alias.

---

## Cross-cutting standards

- New tables in `public`: `GRANT`s in the same migration, RLS enabled, role-scoped policies. `app_events`, `app_metrics`, `job_runs`, `alert_state` and `national_id_access_log` are service-role write / officer read.
- Encryption never in the browser. Helpers are `security definer` with `search_path = ''` and fully qualified identifiers; execute revoked from `anon` and `authenticated`.
- Server logic uses `createServerFn` with `requireSupabaseAuth`. Scheduled work uses `pg_cron` against security-definer SQL. `/api/public/*` only where an external caller is genuinely required, signature-verified.
- Existing OKLCH tokens in `src/styles.css`; no new hex. Arabic-first RTL with logical start/end properties.
- Arabic and English i18n keys ship with every phase.
- **Every migration has a tested** `down`**.** Irreversible steps (column drops) are called out explicitly and gated on a verified backup.
- **Testing — v1 covered only pure logic.** Add: RLS policy tests asserting that each role can and cannot see what it should, run in CI against a seeded database. A policy regression is precisely the empty-page failure mode this plan is trying to detect; a test catches it before users do.

---

## Sequencing and gates


| Phase                                          | Depends on                  | Gate to exit                                                                           |
| ---------------------------------------------- | --------------------------- | -------------------------------------------------------------------------------------- |
| 0 — threat model, classification, key decision | —                           | Written and agreed; accommodation-field audit done                                     |
| 1 — national ID                                | 0                           | §1.10 criteria met; plaintext dropped; rotation rehearsed in staging                   |
| 2 — logging, sink, correlation, metrics        | — (can start parallel to 1) | Redaction tested; correlation id present on >95% of audit rows; Operations tab renders |
| 3 — jobs, retention, alerting                  | 2                           | Every job has a run record; a deliberately broken job pages a named human              |
| 4 — teacher tools                              | 3 for scheduled parts only  | Per feature                                                                            |
| 5 — trainer                                    | —                           | Alias audit clean                                                                      |


Phase 1 remains a shippable increment and should go first by severity. Phase 2 can run in parallel if you have capacity, since it shares no schema with Phase 1. Phase 3 must follow Phase 2. Phase 4 splits per feature.

## Open decisions (must be locked before the dependent phase)

1. Key custody: Vault or application-layer AEAD (Phase 1).
2. Is partial national-ID search actually in use? (Phase 1.6)
3. Retention/erasure matrix by subject state (Phase 1.8).
4. Correlation-id mechanism: request header, RPC wrapper, or server-side audit writes (Phase 2.3).
5. Is `security-alerts.ts` in-process? (Phase 3.4)
6. Who receives operator alerts, by name (Phase 3.4).
7. Announcement fan-out: publish-time or read-time (Phase 4.1).
8. Leave approval chain and schedule impact (Phase 4.4).