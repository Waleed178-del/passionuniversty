# Mobile API facade — `/api/mobile/v1/*`

Goal: give the mobile app the HTTP endpoints it already calls, as thin wrappers over the
logic this project already runs. No business rules are rewritten or duplicated.

## Why this works without duplication

Every domain module in `src/lib/*.server.ts` already takes the same context shape
`{ supabase, userId }` (confirmed in `dashboard.server.ts`, `fees.server.ts`,
`attendance.server.ts`, `requests-workflow.server.ts`, `profile-changes.server.ts`,
`onsite-payments.server.ts`, `id-cards.server.ts`, `courses.server.ts`,
`pdf-docs.server.ts`). The web app's server functions call these modules; the mobile
routes will call the exact same functions with a context built from the mobile bearer
token. One rule, one place, two callers.

Row-level database rules stay the enforcement layer: the client is built from the
caller's own token, never a privileged key.

## Two shared modules first

- `src/lib/mobile-auth.server.ts` — reads `Authorization: Bearer`, verifies it, returns
  `{ userId, supabase }` or a ready 401 JSON response. Mirrors the existing
  `requireSupabaseAuth` middleware logic (including the opaque-key `fetch` shim) rather
  than inventing a second client factory.
- `src/lib/mobile-response.server.ts` — `ok()`, `fail(code)`, and `withMobileRoute()`
  which handles auth, `Accept-Language`, `Idempotency-Key`, try/catch, and maps any
  thrown domain error to one of the eight codes. Guarantees JSON on every path, so the
  app can never receive an HTML error page again.

Routes live at `src/routes/api/mobile/v1/*` — deliberately **not** under `api/public/`,
because they authenticate themselves.

## Delivery order

**M0 — `/me`** (ship and deploy alone). Backed by account/role reads in
`accounts.server.ts` + `roles.ts`. Returns camelCase `id, email, fullName?, phone?,
nationalIdOnFile` (boolean only — never the ID value), `accountStatus`, `roles`.
This single route is what stops the app hanging on its logo screen.

**M1 — read-only core.** `/dashboard`, `/timetable`, `/courses`, `/courses/:id`,
`/grades`, `/fees`, `/fees/invoices/:id`, `/notifications`. Each delegates to the
existing module (`dashboard.server.ts` `buildDashboard`, `timetable.server.ts`,
`courses.server.ts`, `grading.ts`, `fees.server.ts` `studentFees`,
`messaging.server.ts`) and maps the result to the documented DTO in the route file.

**M2 — documents & lessons.** `/id-card` (`id-cards.server.ts` `myCard`/`cardPdf`),
`/documents/:kind?ref=` (`pdf-docs.server.ts` transcript/receipt), `/attendance`
(`studentAttendance`), `/courses/:id/lessons/:lessonId`. Large files return
`{ kind: "pdf-url", pdfUrl }` with a short-lived signed URL; bytes are never proxied.

**M3 — writes.** `/requests` (GET/POST), `/requests/:id`, `/support/tickets` (×3),
`/profile/change-requests` (GET/POST), `/payments/onsite`, `PATCH /notifications/:id`.
Input validated with the **existing** Zod schemas (`*.schemas.ts`) — no new schemas.
Idempotency reuses the pattern already in `support.server.ts` and `payments.server.ts`
(unique key column, replay returns the original row).

**M4 — assignments: deferred.** There is no assignments domain module in this codebase
today, so building those three routes means writing new business logic — outside the
"thin wrapper" rule. Flagged as a separate decision rather than guessed at.

## Cross-cutting

- `Accept-Language: ar|en` honoured for every string the app displays verbatim (stage
  labels, KPI labels, error messages); Arabic remains the default.
- List responses always wrapped as `{ items: [...] }`, plus paging fields.
- Online payments stay frozen; `/payments/onsite` is attestation only.
- Nothing in the signed-in web app, the database schema, row rules, or grants changes.

## Verification

- Per route: JSON content type on success **and** every error path; no token → JSON 401;
  bad `:id` → JSON 404; another user's `:id` → refused by the database; camelCase field
  names match the mobile contract; `Accept-Language: ar` visibly changes strings.
- Automated tests for the auth helper, the error mapper, and idempotent replay.
- Typecheck and production build after each milestone.

## Open contract questions to confirm before M1

1. `/me` field names/casing — the mobile side Zod-validates this, so a mismatch is a hard
   gate failure. Confirm `accountStatus`, `roles`, `nationalIdOnFile`.
2. `/documents/:kind` — settle on `pdf-url` everywhere (recommended) vs base64.
3. Assignments contract (M4) — needs a product decision on what the data actually is.
