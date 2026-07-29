## Goal
Close every remaining gap so no page is a stub and every spec'd workflow works end to end.

## 1. The three empty pages

**Settings** (`/settings`) — profile editing for the signed-in user: name (AR/EN), phone, avatar upload, interface language, theme, MFA toggle. Writes to `profiles`. Super admins additionally get an "Academic terms" panel to create/activate terms (the table exists but has no UI anywhere).

**Administration** (`/administration`, super admin only) — three tabs:
- Users & roles: list profiles, grant/revoke roles in `user_roles`.
- Permissions matrix: view/edit `roles_permissions`.
- Audit log: paginated, filterable read of `audit_log`.

Audit log currently has no writer (inserts are restricted to the service role by design), so a small server function will record role grants, admission decisions, request decisions and exam publishing through the privileged client.

**Documents** (`/documents`) — the student's document hub: issued transcripts, uploaded personal documents (ID, certificates), and files attached to their requests. Students see their own; staff can view a selected student's.

## 2. File uploads (replaces every pasted URL field)
Create two storage buckets — `public-media` (course content, news images) and `private-docs` (assignment submissions, request attachments, student documents) — with access rules matching the existing RLS model. Add a reusable upload component and swap it in on: course content, assignment submission, request attachment, CMS images, avatars, student documents. Existing URL values keep working.

## 3. Enrollment + transcripts (missing SIS workflows)
- Enrollment UI: staff enroll students into courses for a term, view/edit rosters, record grades; students see their enrolled courses per term.
- Transcript generation: server function that snapshots a student's enrollments and computes GPA into `transcripts`, plus a printable transcript view surfaced on Documents.

## 4. Notifications inbox
Per-user read/unread state (`read_at` already exists), an unread badge on the header bell, a dropdown of recent items, and mark-as-read / mark-all-read. Broadcast composing stays as-is for staff.

## 5. Requests e-payment
Add a fee step for paid request types (document issuance etc.): fee shown on submission, a payments record, staff-side "payment received" confirmation gating the request from moving forward. Manual/offline confirmation only — no card processor is wired up unless you want one.

## Technical notes
- New tables: `student_documents`, `request_payments`. Both get GRANTs, RLS and owner/staff policies in one migration; indexes on the new foreign keys.
- Storage bucket policies mirror the existing `has_role` based model in the `private` schema.
- Privileged writes (audit log, transcript snapshot, role grants) go through `createServerFn` with the admin client after verifying the caller's role via the authenticated client.
- All new lists are paginated and use the existing TanStack Query cache defaults, consistent with the performance pass.

## Order of work
1. Migration (new tables, buckets, policies, indexes)
2. Settings + Administration + audit writer
3. Uploads component and swap-in across modules
4. Enrollment + transcripts + Documents page
5. Notifications inbox
6. Request payments
