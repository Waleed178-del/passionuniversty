&nbsp;

---

```markdown
# Academic & Training Portal Intake System — Corrected Plan (v2)

This supersedes v1. Every conflict below was verified against the existing codebase
and the platform technical documentation before resolution.

## 0. Corrections applied to v1

v1 contained five contradictions that are resolved here:

1. v1 ignored `handle_new_user()`, which auto-grants `student` to every new auth user.
2. v1 placed anonymous intake submission behind `createServerFn`, which always requires
   an authenticated session. Anonymous submission is architecturally impossible there.
3. v1 required anonymous uploads into a private bucket, which RLS forbids.
4. v1 generated a `username` as a login credential, but the auth surface supports only
   email plus password and Google OAuth. v1 then contradicted itself by stating the real
   email is the login identity.
5. v1 stated no intake account may log in before approval while also keeping student
   self-service sign-up, which signs the user in immediately.

## 1. What exists today (verified)

- Public `/apply`: account creation via `signUpSchema`, then `AdmissionWizard` for the
  signed-in applicant.
- `AdmissionWizard`: five steps, Zod contract in `src/lib/admissions.schemas.ts`, writes
  `students`, `admissions`, and `student_documents`, with compensating storage delete.
- `FileUpload`: single file, MIME plus size checks in `src/lib/storage.ts`, 20 MB ceiling,
  private `private-docs` bucket, signed URL reads.
- Roles live only in `user_roles`. `handle_new_user()` grants `student` on every signup.
- `protect_profile_identity_fields()` reverts self-edits of name and email unless the
  caller is `service_role` or privileged.
- No national ID field exists. No instructor application surface exists.

## 2. Resolved architecture decision (this replaces v1's core assumption)

**Both roles create an account first, using the existing sign-up on `/apply`.**
The intake form is therefore always authenticated. This single decision removes the
anonymous public write route, the anonymous upload path, the service-role file ingest,
and the account-ban mechanism.

Access is controlled by roles and application status, not by banning accounts.
An unapproved instructor holds only the default `student` role and has no `students` row,
so RLS already grants them access to nothing. No new gate is required.

**Approval action for an instructor:** grant `teacher` and revoke the default `student`
role in the same audited transaction. Revoking the default role is mandatory. Without it
every approved instructor permanently retains student-scoped access.

**Approval action for a student:** the existing admissions decision flow is unchanged.

## 3. Conflicts and resolutions

| Conflict | Existing | Required | Resolution | Class |
| --- | --- | --- | --- | --- |
| Default role | `handle_new_user()` grants `student` to all | Instructor must be `teacher` | **Adapt**: leave the trigger untouched. Approval grants `teacher` and revokes `student` in one audited mutation. | Adapt |
| Anonymous submission | All server fns require auth | Applicant has no account yet | **Replace v1**: applicant signs up first via the existing flow. Intake is authenticated. No `api/public` route is added. | Replace |
| Anonymous upload | Private buckets, signed URLs, RLS scoped to owner | Files before account exists | **Replace v1**: uploads happen after sign-in, under the applicant's own identity, into `private-docs` at `intake/{auth_uid}/{category}/{uuid}`. | Replace |
| Login credentials | Email plus password, or Google | Generated username and temp password | **Adapt**: applicant sets their own password at sign-up. The system generates a `reference_code` (application tracking) and a `directory_handle` (support and staff lookup). The success screen states the login identity is the applicant's email. See §9 for the flagged alternative. | Adapt |
| Approval gating | Sign-up signs the user in | No access before approval | **Adapt**: sign-in is allowed, meaningful access is not. Gating is role plus status, not account ban. | Adapt |
| National ID uniqueness | Field does not exist | Must be globally unique and race-safe | **Merge**: one `national_id_registry` table owns the constraint. Per-table unique indexes cannot enforce cross-table uniqueness. | Merge |
| Rejected application locks an ID | n/a | Applicant may reapply | **Adapt**: registry rows are deleted on rejection inside the same transaction as the status change. | Adapt |
| `students.nationality` / `id` | `id` is a surrogate UUID, `nationality` is a country | National ID | **Extend**: new columns. No reuse of `id`. | Extend |
| Single-file uploads | `FileUpload` holds one ref | Multi-file categories | **Extend** `FileUpload` with an optional multi mode. Existing call sites keep their current signature and behaviour. | Extend |
| Scattered upload rules | Global allow-list only | Per-category rules | **Merge**: one `intake-files.ts` rule table drives UI copy, client checks, and server re-validation. | Merge |
| Two application stores | Students already use `admissions` plus `student_documents` | Unified intake | **Merge at the UI layer only**: `/apply` gets one role toggle. Students continue writing to `admissions` and `student_documents`. `instructor_applications` is instructor-only. No parallel system for students. | Merge |
| Profile name and email writes | `protect_profile_identity_fields()` reverts client edits | Intake writes applicant name | **Adapt**: profile fields are written by the server using `supabaseAdmin`, never from the browser. | Adapt |

## 4. Data model

### `public.national_id_registry` (single source of truth for uniqueness)


```

national_id_normalized text primary key owner_kind text not null check (owner_kind in ('instructor_application','student')) owner_id uuid not null created_at timestamptz not null default now()

```

Cross-table uniqueness is not expressible as two separate unique indexes. This table is
the only race-safe mechanism. Every intake path inserts here first inside the same
transaction as the application row. A unique violation maps to a field-level duplicate
error. Rejection deletes the row so the identifier is released.

### `public.instructor_applications`


```

id, user_id (fk [profiles.id](http://profiles.id)), full_name, phone, email, national_id, national_id_normalized (GENERATED ALWAYS AS (upper(regexp_replace(national_id, '[^a-zA-Z0-9]', '', 'g'))) STORED), competencies competency_code[] not null check (array_length(competencies,1) >= 1), status intake_status not null default 'pending', reference_code text not null unique, directory_handle text unique, decided_by uuid, decided_at timestamptz, review_note text, created_at, updated_at

```

Normalization is a generated column, not application logic. This prevents the server and
the database from ever disagreeing about what a duplicate is.

New enums: `intake_status` (`pending`, `approved`, `rejected`),
`competency_code` (`management`, `marketing_sales`, `software_engineering`,
`database_systems`, `networking_infrastructure`). Labels live in `en.json` and `ar.json`
as `intake.competency.*`, never as stored text.

### `public.instructor_application_files`


```

id, application_id (fk, on delete cascade), category intake_file_category, original_filename, storage_ref, mime_type, size_bytes, metadata jsonb, created_at

```

### `public.students` additions


```

national_id text null national_id_normalized text GENERATED ALWAYS AS (...) STORED

```

No unique index here. Uniqueness is owned by `national_id_registry`.

### Migration order (mandatory, per platform rules)

For every new table, in the same migration and in this exact order:
`CREATE TABLE` then `GRANT` then `ENABLE ROW LEVEL SECURITY` then `CREATE POLICY`.
A table without grants is unreachable through the Data API even with correct policies.

### RLS

- Applicant reads and inserts own rows, matched through `auth.uid()`, never a client-supplied id.
- Reviewers read all and decide, through a new helper
  `public.is_intake_reviewer(uid)`, declared `SECURITY DEFINER` with
  `SET search_path = public, pg_temp`. Members mirror `is_registry_officer` plus
  `department_head` and `dean`.
- `anon` receives no grant and no policy on any intake table.
- `instructor_application_files` inherits the parent application scope.
- Registry table is `service_role` only. It is never read by the browser.

## 5. Server work

- `src/lib/intake.schemas.ts` — shared Zod. Name, international phone, email, national ID,
  competency enum, file manifest. Same schema on client and server.
- `src/lib/intake-files.ts` — one rule table per category:
  `profile_photo` (required, exactly 1, jpg/jpeg/png),
  `national_id_scan` (required, exactly 1, pdf/jpg/jpeg/png),
  `academic_certificate` (required, 1 to 5, pdf/jpg/jpeg/png),
  `experience_certificate` (optional, 0 to 5, pdf/jpg/jpeg/png),
  `resume` (optional, exactly 1, pdf/docx).
  Each entry carries required, multiple, mime list, extensions, max size, max count.
  This same object drives UI copy, client validation, server re-validation, error text,
  and tests.
- `src/lib/intake.server.ts` and `src/lib/intake.functions.ts`, following the four-file
  convention. `*.functions.ts` module scope stays free of runtime code. Heavy imports
  happen inside handlers with `await import(...)`.
  - `submitInstructorApplication` — re-validates input and the file manifest against the
    rule table, inserts the registry row, the application row, and the file rows in one
    transaction, and compensating-deletes uploaded objects on any failure.
  - `listPendingIntake` and `getIntakeApplication` — reviewer scoped, file reads through
    server-minted signed URLs only.
  - `decideIntake` — reviewer only. On approve, grants `teacher`, revokes `student`,
    queues the bilingual email into `email_outbox`, and inserts a `notifications` row.
    On reject, deletes the registry row and records the note. Both paths go through
    `audited-mutation.ts` into `audit_log`.
- Rate limiting through the existing `rate-limit.server.ts` on submission and on any
  availability probe.
- No module-scope randomness. `crypto.getRandomValues` and `crypto.randomUUID` are called
  inside handler bodies only. A top-level call throws in the Worker runtime.
- `reference_code` and `directory_handle` are generated inside the handler with a
  collision retry, or in SQL. Never at module scope.
- No `api/public` route is added. No Supabase Edge Function is added.

### Removed from v1

`checkNationalIdAvailability` as a live probe is **dropped**. An endpoint that reports
whether a given national ID is registered at the university is an enumeration oracle
against real identity documents. Duplicate detection happens at submit, with a clear
field-level error. If inline feedback is later required, it must be authenticated, rate
limited per user, and restricted to the caller's own submitted value.

## 6. UI work

- `/apply` keeps its current two-phase shape. Phase one is the existing account creation.
  Phase two gains a segmented **Instructor / Student** control, Instructor default,
  accessible tabs, role-preserving switch for shared personal fields.
- New components under `src/components/intake/`: `RoleSelector`, `PersonalInformation`,
  `RequiredDocuments`, `OptionalDocuments`, `SubjectMapping`, `ReviewStep`,
  `SubmitSection`, `IntakeSuccess`.
- `IntakeSuccess` displays the reference code, the login identity (the applicant's email,
  labelled explicitly as the login identity), the directory handle, next steps, and the
  statement that access opens after review. Copy actions for reference code and handle,
  with visible fallback text when the clipboard API fails.
- `FileUpload` gains optional multi mode, drag and drop, per-file name, size, remove and
  replace, progress, and state indication that never relies on colour alone. Accepted
  formats and limits are shown before selection. Existing single-file call sites are
  untouched.
- Student tab reuses the extended `AdmissionWizard` with a new identity step for phone and
  national ID. Student documents continue to write to `student_documents`.
- Reviewer queue under `/administration`, alongside the existing profile-change review
  queue. Pending list, document viewer through signed URLs, approve and reject with note.
- Full `ar` and `en` keys added to both files together. Logical properties only, no
  physical spacing utilities. Labelled inputs, keyboard-accessible tabs and uploads,
  `aria-live` validation summary.

## 7. Validation and QA

Layered: field level on blur or meaningful input, then form submit, then server
re-validation, then database constraints. Errors state what is wrong and what to do.
No valid input is cleared on failure. Submit locks while in flight.

Tests to add:
- National ID normalization, including the generated-column behaviour.
- Concurrent duplicate submission against `national_id_registry`.
- File rule enforcement per category, including count ceilings and signature checks.
- Reference code and directory handle collision retry.
- Approval path: `teacher` granted **and** `student` revoked.
- Rejection path: registry row released, reapplication succeeds.
- Role-switch state retention.
- Reviewer RLS: a non-reviewer cannot read any application or file.

Regression: run the existing unit suite and the `/apply` plus admissions wizard e2e
journeys. The documented baseline is 136 unit tests across 13 files. If the working tree
reports a different count, reconcile the documentation before merging rather than
assuming the number in this plan.

Also verify no regression on shared surfaces touched by this work: `FileUpload` call
sites, `/apply`, the admissions wizard, `/administration`, and global styles.

## 8. Assumptions (documented, minimal)

- Approval notification reuses `email_outbox` with bilingual templates from
  `src/lib/email-templates.ts`.
- Competency list is exactly the five given options, stored as enum codes.
- Intake files live in the existing `private-docs` bucket under
  `intake/{auth_uid}/{category}/{uuid}`.
- Reviewer group is registry officers plus `department_head` and `dean`.

## 9. Flagged decision, do not implement without a ruling

The original brief asked for a generated username and temporary password shown on the
success screen. That is incompatible with the current auth surface, which has no username
login and no forced password change gate. The `_authenticated` layout is
integration-managed and per-page auth guards are prohibited, so a first-login reset gate
cannot be added cleanly.

Two options exist.

**Option A (implemented above).** The applicant sets their own password at sign-up. The
system issues a reference code and a directory handle. Zero new auth surface. Zero new
gate. Recommended.

**Option B.** Keep generated credentials. This requires an admin password set through
`supabaseAdmin.auth.admin.updateUserById`, a `must_change_password` flag, and a redirect
mechanism that does not touch the managed layout. It also means displaying a plaintext
password in the browser once. Do not build this without an explicit decision, because it
adds an auth path that the current documentation does not cover.

```

---