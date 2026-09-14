# 1 — Backend integration

Verified 2026-09-14 against `src/lib/mobile-auth.server.ts`,
`src/lib/mobile-response.server.ts` and every route in
`src/routes/api/mobile/v1/`.

## 1.1 What the app talks to

One surface only: `https<base>/api/mobile/v1/*`. These are HTTP JSON endpoints
that authenticate themselves with a bearer token. They are **not** under
`/api/public/`, so they are never anonymous.

Direct database access from the app is also possible with the public key, but
prefer the facade: it already applies the term/enrolment/document rules the
portal applies, and it returns bilingual, camelCase payloads.

## 1.2 Sign-in

Accounts live in the platform's own auth service. The app signs in with email +
password against:

```
POST <SUPABASE_URL>/auth/v1/token?grant_type=password
apikey: <PUBLISHABLE_KEY>
content-type: application/json

{ "email": "...", "password": "..." }
```

Values to build with:

- `SUPABASE_URL` and `PUBLISHABLE_KEY` come from the web project's `.env`
  (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`). Both are safe to ship.
- The response gives `access_token` (short-lived) and `refresh_token`. Store
  them in the platform secure store (Keychain / EncryptedSharedPreferences),
  never in plain preferences or a log.
- Refresh with `grant_type=refresh_token` before expiry, and again after any
  `401`, once. A second `401` means sign the student out.

There is no anonymous sign-up in the app, no social provider requirement, and no
second credential path. New students apply through the public web application
form.

## 1.3 Every request

```
GET /api/mobile/v1/courses
Authorization: Bearer <access_token>
Accept-Language: ar          # or en — Arabic is the default
Idempotency-Key: <uuid>      # required on every POST that creates something
```

`Accept-Language` decides the language of titles, labels and error messages that
the app displays verbatim.

## 1.4 Response envelope

Success — always HTTP 200:

```json
{ "ok": true, "data": { ... } }
```

Failure — never HTML, on every path including crashes:

```json
{ "ok": false, "error": { "code": "forbidden", "message": "لا تملك صلاحية هذا الإجراء." } }
```

Lists are wrapped: `{ "items": [...], "page": 1, "pageSize": 20, "total": 42 }`.

| `code` | HTTP | App behaviour |
| --- | --- | --- |
| `unauthorized` | 401 | Refresh once, then sign out |
| `forbidden` | 403 | Show the message; do not retry |
| `not_found` | 404 | Empty state |
| `invalid_input` | 422 | Field-level error; do not retry unchanged |
| `rate_limited` | 429 | Back off, retry later |
| `credits_exhausted` | 429 | Show the message |
| `upstream_failed` | 502 | Offer retry |
| `internal_error` | 500 | Show the message with its `ref`; the same `ref` is in the server log |

`message` is already translated. Never build your own copy from `code`.

## 1.5 What enforces the rules

Each request builds a database client from the caller's own token, so
row-level rules decide what the caller sees. Consequences worth knowing:

- A student sees only their own enrolments, invoices, grades, requests, tickets
  and notifications. Asking for someone else's id returns `forbidden` or
  `not_found`, not the row.
- Unreleased grades are absent from the payload — not present-but-hidden.
- Course material access needs staff role, being the course instructor, or an
  active enrolment.

## 1.6 Deliberately not available to the app

- Staff/registrar/finance/dean queues and any approval action.
- Exam sitting and proctoring.
- Online payment (frozen platform-wide). On-site payment is a declaration the
  finance office still confirms.
- Reading a stored National ID. `/me` returns `nationalIdOnFile: true|false`
  only, and there is no reveal endpoint.
- Any privileged key, service role, or admin capability.

## 1.7 Account gate

`GET /api/mobile/v1/me` is the first call after sign-in. `accountStatus` decides
the app's next screen:

| `accountStatus` | Screen |
| --- | --- |
| `approved` | Home |
| `pending` | "Awaiting approval" — poll `/me`, no other calls |
| anything else | Blocked screen with support contact |

`roles` is an array (`student`, `teacher`, `trainer`, …). The app's features are
student features; use `roles` only to hide what the person cannot use.

## 1.8 Offline

Read-only caching is allowed for: `/me`, `/dashboard`, `/timetable`,
`/courses`, course material text, `/grades`, `/notifications`. Never cache a
signed file URL beyond its expiry, and never queue a write while offline —
requests, tickets and payment declarations must be sent by a person who can see
the result.
