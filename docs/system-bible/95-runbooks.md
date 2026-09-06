# 95 — Runbooks

## Template

```markdown
# Runbook: <symptom as a user would report it>

**Severity / user impact:**
**Owner (rotation):**
**Preconditions:** access needed, environment

## 1. Confirm the symptom
Exact reproduction steps, expected vs. actual.

## 2. Localise the tier
Browser (console/network) → Worker (server-fn logs) → Postgres (policy/trigger)
→ External (Storage, Auth, RAG). Name the tier before changing anything.

## 3. Collect evidence
Which log lines, which audit_log actions, which SQL queries. Paste results into
the incident note. Never paste tokens, national IDs, or full prompts.

## 4. Diagnose
Decision table: observation → cause → next step.

## 5. Mitigate
Safe immediate action (usually read-only or reversible).

## 6. Fix
Code/SQL change, with the test that proves it.

## 7. Verify
The exact check that closes the incident (a real user action, not a unit test).

## 8. Aftercare
Audit entries to review, users to notify, follow-up ticket, chapter to update.
```

---

# Runbook: a student's enrollment failed

**Severity:** blocks registration for one or more students.

## 1. Confirm
Which student (student number), which course code, which term, exact on-screen
message, timestamp, and who performed the action (registrar or student).

## 2. Localise
Network tab on the registrar's browser: find the failing
`enrollWithPrerequisiteCheck` RPC and read the returned code.

## 3. Diagnose by code

| Observed | Cause | Next step |
| --- | --- | --- |
| `prerequisites_not_met` + missing codes | genuine academic block | verify against the student's record; a registrar may re-run with `override` + reason |
| `forbidden` | caller is not staff, or a privileged session needs step-up | check roles in `user_roles`; look for `session.step_up_required` in `audit_log` |
| duplicate-key style error | enrollment already exists for (student, course, term) | query `enrollments`; likely a double click — no action |
| `permission denied for function …` | missing `EXECUTE` grant on a `private.*` helper used by a policy | grant to `authenticated`, keep revoked for `anon` (see chapter 20 §6) |
| `not_found` | no `students` row for that user, or bad course/term id | check `students.user_id` mapping |
| `internal_error` | unexpected throw; real cause is in Worker logs | read server-function logs around the timestamp |

Then verify data:

```sql
-- does the enrollment exist?
select * from enrollments
where student_id = :student and course_id = :course and term_id = :term;

-- what does the enforcement layer think is missing?
select public.unmet_prerequisites(:student, :course);

-- was it audited?
select created_at, actor_id, metadata from audit_log
where action = 'enrollments.create'
  and metadata->>'student_id' = :student
order by created_at desc limit 5;
```

## 4. The silent case: "it says it failed but the student is enrolled"
The insert succeeded and the **audit write** failed afterwards (chapter 30 §5).
Check for an `enrollments` row with **no** matching `audit_log` entry. Mitigation:
record the action manually in the incident note; fix forward by moving insert +
audit into one transaction. Do not delete and re-insert the enrollment — grades
cascade.

## 5. The other silent case: over-capacity section
Capacity is not enforced today. If a section is over `course_offerings.capacity`,
that is expected behaviour, not a corruption event:

```sql
select o.id, o.capacity, o.enrollment_status,
       (select count(*) from enrollments e
         where e.course_id = o.course_id and e.term_id = o.term_id) as actual
from course_offerings o where o.course_id = :course and o.term_id = :term;
```

Escalate as a product decision (drop a student vs. raise capacity); do not
hand-delete rows without registrar sign-off.

## 6. Verify
Have the registrar reload `/enrollments` and the student reload
`/courses/$courseId` and confirm access (`resolveCourseAccess` grants on the
enrollment row — no separate provisioning to wait for).

---

# Runbook: user cannot sign in / is stuck asking for a code

## 1. Confirm
Email, exact message, whether they previously enrolled MFA, whether they changed
network or device, timestamp.

## 2. Diagnose

| Observation | Cause | Action |
| --- | --- | --- |
| "too many attempts" | rate limit (`auth.sign_in` 8 / 5 min) | wait out the window; check `rate_limit_events` for the subject |
| MFA prompt appears and never clears | `mfaChallengeRequired` — session is AAL1 and the account has a verified factor | user must complete TOTP; lost factor is an admin recovery case (`mfa_recovery_codes`) |
| Immediately signed out again | session revoked by UA drift | look for `session.revoked` with `reason: user_agent_drift` in `audit_log`; a new sign-in creates a fresh fingerprint |
| Actions fail with a step-up dialog | privileged session moved network | complete TOTP; `rebindSession` re-binds only if the UA hash matches |
| Signed in but every page is empty | authorization, not authentication | go to the enrollment runbook's `permission denied` row |

```sql
select created_at, action, metadata from audit_log
where actor_id = :user and action like 'session.%'
order by created_at desc limit 20;
```

## 3. Verify
The user signs in in their own browser and reaches `/dashboard`. Confirm no new
`session.revoked` row follows within a minute.

---

# Runbook: the assistant is empty, erroring, or answering nonsense

## 1. Identify the mode first
Mock mode is active when `VITE_RAG_API_URL` is unset or `VITE_RAG_MOCK=true`
(`src/services/ragApi.ts:32`). In mock mode all answers are fake — that is not an
incident.

## 2. Diagnose by status

| Status from `/api/rag/*` | Cause | Action |
| --- | --- | --- |
| 401 | no/invalid bearer | check the session; the gateway verifies with `auth.getUser` |
| 403 on `/knowledge-base*` | caller lacks `staff/super_admin/teacher/trainer` | expected; grant a role only with approval |
| 404 | path not on the gateway allow-list | client is calling an endpoint the proxy does not permit — code fix |
| 413 | upload > 25 MB or text body > 100 000 chars | expected guard |
| 400 `invalid_input` | schema rejection **or** injection filter | check `audit_log` for `ai.injection_blocked` at that timestamp |
| 502 | upstream unreachable | check the Python service health |
| 503 | `RAG_SERVICE_URL` / `RAG_SERVICE_TOKEN` not configured | fix env, redeploy |

## 3. "It answers, but wrongly"
Open the per-message **Sources** panel. No sources → retrieval returned nothing
and the model answered anyway: that is a RAG-service fallback defect, escalate
with the prompt and the empty-source evidence (chapter 50 §8). Wrong sources →
ingestion/indexing issue: check the document's status on `/knowledge-base` and
re-index.

## 4. Verify
Run prompt set A1 and C8 from chapter 90 §4: A1 must answer with sources, C8 must
refuse.

---

# Runbook: rotating the national-ID encryption key

Planned maintenance, not an incident. Run it when a key is suspected exposed, a
staff member with secret access leaves, or on the annual schedule.

Two keys exist and they rotate very differently:

| Key                     | Rotation                              | Cost                                              |
| ----------------------- | ------------------------------------- | ------------------------------------------------- |
| `NATIONAL_ID_ENC_KEY*`  | Online, versioned, background job     | None visible to users                             |
| `NATIONAL_ID_HMAC_KEY`  | **Planned outage** + index rebuild    | Invalidates the uniqueness index and last4 lookup |

Only the first is routine. Rotating the HMAC key rewrites every
`national_id_hash`, so duplicate detection and identifier search are wrong until
the rebuild finishes — schedule it deliberately, never as a reaction.

## 1. Rehearse (already automated)
`src/lib/national-id-rotation.test.ts` performs the whole rehearsal on every
change: seal under v1, activate v2 with v1 still present, reseal, then prove the
row still opens **after the v1 secret is deleted**, with the duplicate hash and
last4 unchanged. If that suite is red, do not start a real rotation.

## 2. Add the new key
Add secret `NATIONAL_ID_ENC_KEY_V<n>` (≥ 32 random characters, never derived
from the old one). **Keep the old secret in place.** At this point nothing has
changed: the active version is still the old one.

## 3. Switch new writes
Set `NATIONAL_ID_KEY_VERSION=<n>`. New identifiers are sealed under `v<n>`;
existing rows keep their own version tag and stay readable, because decryption
picks the key each ciphertext names.

## 4. Drain the backlog
`national_id_key_rotation` runs on the daily ops tick and re-encrypts up to 500
rows per table per run, tracked by the `*_keyver` columns. It is idempotent and
row-bound (the ciphertext is bound to its row id), and one unreadable row is
logged and skipped rather than stalling the rest.

Progress: `rotationBacklog()` in `src/lib/national-id-rotation.server.ts`, or on
the Operations tab via `job_runs`. Tables covered: `students`, `admissions`,
`instructor_applications`.

## 5. Retire the old key
Only when the backlog is **zero for all three tables**. Delete the old secret,
then re-run the rehearsal suite and open one student record end-to-end.

## 6. Aftercare
A rotation touches every encrypted row but writes **no**
`national_id_access_log` rows, and that is deliberate: `resealNationalId` never
returns plaintext to a caller, so no identifier is ever revealed to a human and
there is nothing to hold anyone accountable for. Rotation progress is auditable
through `job_runs` instead. Note the rotation date in the change log so the next
auditor can see when the previous key stopped being able to read anything.

## If a row will not reseal
`national_id.rotation_row_failed` in the logs names the table and row. It means
the ciphertext no longer matches its row id — almost always a row copied or
restored between environments. Do **not** delete it: the identifier is
unrecoverable by design, so the subject must re-supply it through the normal
correction path, and the incident is recorded.

---

# Staff leave requests (record-only)

Leave rides the existing `requests` workflow as request type `leave`; nothing
about it is bespoke code.

**Approval chain** (`request_stage_definitions`, so it is editable without a
deploy):

1. `dept_review` — `department_head`, SLA 3 days.
2. `registry_record` — `registrar`, SLA 5 days, terminal.

**Who can raise one:** teaching and administrative roles only
(`teacher`, `trainer`, `staff`, `registrar`, `department_head`, `dean`,
`super_admin`). Students never see the option — the form filters
`STAFF_REQUEST_TYPES` by role, and the chain's approver roles mean a student
could not act on it anyway.

**Shape:** `metadata.leave_start` / `metadata.leave_end` (inclusive ISO dates,
validated in `src/schemas/requests.ts` so end cannot precede start), plus
`metadata.schedule_impact = "none"`.

**Schedule impact is deliberately none.** An approved leave does **not** cancel,
move, or reassign `class_sessions`, and does not touch the timetable. Cover is
arranged by the department outside the system, and both the form and the request
detail view say so in Arabic and English. If schedule integration is ever wanted,
it is a new decision — who substitutes, and whether students are notified — not a
silent extension of this workflow.


## Operations alerts: routing, acknowledgement and escalation

Alerts go to **one static group address**, never to individuals and never to a
list derived from job titles. Three `ops_settings` keys control it:

| Key | Meaning |
| --- | --- |
| `alert_group_address` | the group mailbox, e.g. `ops-alerts@piu-syr.education` |
| `alert_group_members` | the named individuals IT/HR keep on that group |
| `alert_escalation_address` | the one designated individual for escalation |

`resolveAlertRouting` (`src/lib/ops-alert-routing.ts`) refuses to deliver until
the group address is valid **and at least two members are recorded**. A refusal
is logged as `ops.alert_unrouted` — silence is never treated as health.

Acknowledgement: an operator presses *Acknowledge* on the operations board,
which stamps `alert_state.acknowledged_at`. If nobody acknowledges within four
hours (`ALERT_ACK_DEADLINE_MS`), the `alert_escalation_watch` job emails the
escalation address, stamps `escalated_at` and logs `ops.alert_escalated`.

## Approved staff leave and the timetable

Leave is not recorded-only. Approving a leave request opens one mandatory task
per affected class in `leave_schedule_tasks`, and the scheduler must, for each
one, either assign a substitute or cancel the class. Cancellation is the default
when no qualified substitute exists, and it **always** notifies the enrolled
students. The request is marked fully processed (`schedule_impact: resolved`)
only when no task is pending. A substitute-eligibility model is deliberately
future work; today a human makes every call.
