# Academic & Training Portal Intake System

Extends the existing public application flow rather than replacing it. Confirmed decisions:
instructors get staff-free self-registration with **generated credentials**, students keep
self-service sign-up and the **existing 5-step wizard (extended)**, and **no intake account can
log in until staff approve it**.

## What exists today (verified)

- Public `/apply` route: account creation (email + password, `signUpSchema`) then the
  `AdmissionWizard` for signed-in applicants.
- `AdmissionWizard`: 5 steps (program/term, biographic, emergency contact, academic history,
  documents), Zod contract in `src/lib/admissions.schemas.ts`, writes `students`, `admissions`,
  and two `student_documents` rows with a compensating storage delete on failure.
- `FileUpload` (`src/components/common/FileUpload.tsx`): single file only, no drag & drop, no
  progress, no per-category rule set; MIME + size checks in `src/lib/storage.ts`
  (20 MB ceiling, allow-list), private `private-docs` bucket, signed-URL reads.
- Roles from `user_roles` only; `student` granted by the `handle_new_user` trigger.
- No National ID/passport field anywhere, and no instructor application surface — `/teachers`
  is staff-side assignment management only.

## Conflicts and resolutions

| Conflict | Existing | Required | Resolution |
| --- | --- | --- | --- |
| Login credentials | Applicant chooses password | Generated username + temp password | **Merge**: instructors only. Server creates the auth user with a generated login-email alias and a random temp password; students keep self-service. |
| Immediate access | Sign-up logs the user straight in | Login only after approval | **Adapt**: intake account is created but banned until approval; approval lifts the ban and emails the applicant. |
| `students.nationality` / `id` | `id` is a surrogate UUID; `nationality` is a country | National ID / passport | **Extend**: brand-new `national_id` + `national_id_normalized` columns on the applicant record. No reuse of `id`. |
| Single-file uploads | `FileUpload` holds one ref | Multi-file categories with per-file removal | **Extend** `FileUpload` with an optional multi-file mode; existing single-value call sites keep working unchanged. |
| Scattered upload rules | Global allow-list only | Per-category rules | **Merge**: one `intake-files.ts` rule table drives UI copy, client checks, and server re-validation. |
| Student form | 5-step wizard | Name/phone/email/National ID + photo + certificates | **Extend the wizard** (per your choice): add an identity step; no second student form. |

## Data model

New table `public.intake_applications` (one row per intake submission):
`role` (`instructor` \| `student`), `full_name`, `phone`, `email`, `national_id`,
`national_id_normalized`, `subjects` (text[] of competency codes), `status`
(`pending` \| `approved` \| `rejected`), `user_id`, `reference_code`, `login_username`,
`must_change_password`, `decided_by`, `decided_at`, `review_note`.

- `UNIQUE (national_id_normalized)` — the database is the final authority, so two concurrent
  submissions of the same ID cannot both succeed.
- New table `public.intake_application_files`: `application_id`, `category`, `original_filename`,
  `storage_ref`, `mime_type`, `size_bytes`, `metadata`.
- Students table gains `national_id` / `national_id_normalized` (nullable, unique when present)
  so existing student rows stay valid.
- RLS: applicant reads own rows; registry/student-affairs read and decide all; `anon` gets no
  read. Files inherit the same scope. Grants written alongside each table.

## Server work

- `src/lib/intake.schemas.ts` — shared Zod: name, international phone, email, National ID
  (normalized: upper-cased, non-alphanumerics stripped), competency enum, file manifests.
- `src/lib/intake-files.ts` — single source of truth per category: required, multiple, MIME list,
  extensions, max size, max count. Categories: `profile_photo` (required, 1, jpg/png),
  `national_id_scan` (required, 1, pdf/jpg/png), `academic_certificate` (required, 1..5,
  pdf/jpg/png), `experience_certificate` (optional, 0..5), `resume` (optional, 1, pdf/docx).
- `src/lib/intake.server.ts` + `intake.functions.ts`:
  - `checkNationalIdAvailability` — debounced availability probe, rate-limited via the existing
    `rate-limit.server.ts`, returns only taken/free (no record data).
  - `submitIntake` — re-validates everything server-side, re-checks the manifest against the rule
    table, creates the auth user (banned) via `supabaseAdmin`, inserts application + file rows,
    generates credentials, and compensating-deletes uploaded objects if any step fails. Unique
    violation on the ID maps to a field-level duplicate error.
  - `decideIntake` — registry-only; on approve, un-bans the user, grants `teacher` or `student`
    in `user_roles`, and writes an `audit_log` entry through `audited-mutation.ts`.
- Credentials: username derived from name + collision suffix; password from
  `crypto.getRandomValues` (never derived from the National ID), never logged, never returned
  after the initial response; `must_change_password` forces a reset at first login.

## UI work

- `/apply` becomes the single intake surface with a segmented **Instructor / Student** control,
  Instructor default, role-preserving switch (shared personal fields survive the switch).
- New components under `src/components/intake/`: `RoleSelector`, `PersonalInformation`,
  `RequiredDocuments`, `OptionalDocuments`, `SubjectMapping`, `ReviewStep`, `SubmitSection`,
  `IntakeSuccess` (`CredentialCard` + copy-username / copy-password / copy-all with a
  "save this now, it will not be shown again" notice and visible fallback text).
- `FileUpload` gains multi-file support, drag & drop, per-file name/size/remove/replace, progress,
  and non-color-only state indication; accepted formats and limits are shown before selection.
- Student tab reuses the extended wizard: new identity step (phone + National ID) plus profile
  photo and multi-certificate uploads.
- Staff review queue in `/administration`: pending list, document viewer via signed URLs, approve
  / reject with note.
- Full `ar`/`en` strings, logical-property spacing, labelled inputs, keyboard-accessible tabs and
  uploads, `aria-live` validation summary.

## Validation and QA

Layered: field-level (blur / meaningful input) → form submit → server re-validation → DB
constraints. Errors state what is wrong and what to do; no valid input is cleared on failure;
submit locks while in flight.

Tests: National ID normalization and duplicate race, file rule enforcement per category, username
collision, credential randomness, role-switch state retention, approval gating (banned user cannot
sign in), plus a regression run of the existing 192-test suite and the `/apply` + admissions
wizard e2e journeys.

## Assumptions

- Instructor login alias uses the applicant's real email as the auth identity; the generated
  username is shown to the user and stored for support lookups.
- Approval notification reuses the existing `email_outbox` pipeline.
- Competency list is exactly the five bilingual options given; stored as codes, not free text.
