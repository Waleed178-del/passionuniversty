# Platform Upgrade — i18n/RTL, CMS Builder, RBAC, Workflows, Payments

Five slices, each reviewed before the next. Existing routes, features and data stay in place; everything below extends what is already there (`AuthContext`, `i18n/config.ts`, `cms_pages`, `request_stage_definitions`, `fees.server.ts`, `pdf-docs.server.ts`).

## Slice 1 — i18n / RTL hardening

- Audit every route and shared component for hardcoded direction-dependent classes (`ml-`, `mr-`, `left-`, `right-`, `text-left`) and swap to logical properties (`ms-`, `me-`, `start-`, `end-`, `text-start`).
- Mirror directional icons (chevrons, arrows, back buttons) based on locale.
- Fix table, dialog and dashboard overflow in RTL: horizontal scroll wrappers on wide tables, `min-w-0` + `truncate` on header rows, grid-based header layout on mobile.
- Fill translation gaps in `src/i18n/ar.json` / `en.json` for any literal English strings found in the pass.
- Locale-aware dates and numbers via a small formatter helper used by all lists.

## Slice 2 — CMS block builder

- Add a `blocks` JSONB column on `cms_pages` (existing `body_ar`/`body_en` stay as fallback, so nothing published breaks).
- Block types: hero, rich text, image, gallery, CTA, stats. Each block stores AR + EN text, and images store `alt_ar/alt_en` and `caption_ar/caption_en` (both required for image blocks).
- CMS editor gains a block list: add, delete, reorder (up/down), inline edit, image upload into the existing `media` bucket with validation.
- Public pages render blocks in order when present, otherwise the current prose fallback.
- All rich text passes through the existing `sanitizeRichText`.

## Slice 3 — RBAC, profile lock, data-change requests

- New roles added to `app_role`: `student_affairs`, `exam_board`, `finance_staff`. Existing `staff` keeps its current access (no lockouts); sub-roles add department scope.
- Department scope helper (`src/lib/rbac.ts` + server counterpart) used for route guards, sidebar visibility and server-function checks: finance → fees/invoices, exam board → exams/grading/proctoring, student affairs → admissions/students/requests.
- Profile lock: name, email, phone, photo and student ID become read-only on `/settings`; only locale/theme/notification prefs remain editable. A DB trigger blocks self-updates of locked columns.
- `data_change_requests` table (field, current value, requested value, reason, evidence file, status, decided_by, decision note) with RLS: owner reads own, student affairs / admin read and decide.
- New UI: request form on `/settings`, review queue for staff (approve applies the change server-side, reject records a note), full history retained.

## Slice 4 — Student services: registration workflow, appeals, ID cards

- Course registration ("Mufadala"): `registration_requests` + ranked `registration_preferences`, state machine Submitted → Under Review → Accepted / Rejected / Waitlisted, prerequisite validation reusing `src/lib/curriculum.ts`, student status tracking view and staff review queue.
- Appeals: reuse the existing `requests` + `request_history` stage engine with new appeal types and stage definitions, so state transition history comes for free.
- Digital student ID: card component rendered from verified profile/student data (photo, name AR/EN, student ID, program, barcode/QR of the student number), plus server-side PDF via existing `pdf-docs.server.ts`.
- Bulk export: multi-select in the student directory → one print-ready PDF of selected ID cards (CR80 layout, several per A4 sheet).

## Slice 5 — ShamCash payments + branded invoices

Prepared end-to-end now, with the live credentials plugged in later.

- Payment provider abstraction (`src/lib/payments/`): `initiatePayment`, `verifyPayment`, `parseWebhook` — with a ShamCash adapter reading `SHAMCASH_*` secrets and a sandbox adapter used until keys arrive.
- Checkout flow on `/fees`: pick invoice → create `payment_records` row as pending → redirect/OTP step → return page shows live status.
- Webhook route `src/routes/api/public/payments/shamcash.ts`: HMAC signature verification, idempotent by provider reference, writes confirmed payments (existing triggers recompute invoice state).
- Fallback reconciliation: a poll server function that verifies stale pending payments against the provider, callable from admin UI and schedulable.
- Branded PDF invoice generated on confirmation (institutional header, reference ID, line items, payment timestamp, paid stamp), downloadable from `/fees` and emailed via the existing `email_outbox`.
- When you receive the API key, only the adapter's endpoint constants and the secret need setting.

## Technical notes

- Migrations: `cms_pages.blocks`, new `app_role` values, `data_change_requests`, `registration_requests`, `registration_preferences`, appeal stage definitions, locked-profile-column trigger. Every new public table gets GRANTs + RLS scoped to owner/department role.
- Server logic stays in `*.server.ts` with thin `*.functions.ts` wrappers using `requireSupabaseAuth`; department checks run server-side, never only in the UI.
- Payment secrets stored via the secrets tool, read inside handlers only.
- Vitest units for the RBAC scope matrix, block normalisation, registration state machine and payment webhook parsing; Playwright coverage for the data-change-request and checkout flows. Existing 118 tests must stay green.
