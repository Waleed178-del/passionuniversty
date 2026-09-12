# Mobile REST facade — `/api/mobile/v1/*`

> Quick index only. The full contract, with every request and response shape,
> lives in `04-api-reference.md` — use that when they differ.


All endpoints require `Authorization: Bearer <supabase access token>`.
Optional headers: `Accept-Language: ar|en` (Arabic is the default),
`Idempotency-Key` on writes.

Every response is JSON:

```json
{ "ok": true, "data": { } }
{ "ok": false, "error": { "code": "unauthorized", "message": "…", "ref": "…" } }
```

Codes: `unauthorized` 401, `forbidden` 403, `not_found` 404, `invalid_input` 422,
`rate_limited` / `credits_exhausted` 429, `upstream_failed` 502, `internal_error` 500
(`ref` is included on 500 only, for support lookups).

## Endpoints

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/me` | identity, roles, account status, `nationalIdOnFile` boolean only |
| GET | `/dashboard` | active term + role widgets |
| GET | `/timetable?termId=` | defaults to the active term |
| GET | `/courses?scope=current\|all` | own enrolments |
| GET | `/courses/{courseId}` | overview: lessons, assignments, exams, own grades |
| GET | `/grades` | released grades only |
| GET | `/fees` | balance, invoices, payments |
| GET | `/fees/invoices/{invoiceId}` | invoice + its payments/receipts |
| GET | `/attendance` | own attendance summary |
| GET | `/id-card` | own active student card |
| GET / PATCH | `/notifications` | paged list; PATCH `{all:true}` or `{ids:[…]}` |
| POST | `/documents/transcript` | own transcript PDF |
| POST | `/documents/invoices/{invoiceId}` | invoice PDF |
| POST | `/documents/receipts/{receiptId}` | receipt PDF |
| GET / POST | `/requests` | own requests; create runs the real approval chain |
| GET / POST | `/support/tickets` | own tickets; create accepts `Idempotency-Key` |
| GET / POST | `/support/tickets/{ticketId}` | thread; POST `{body}` replies |
| GET / POST | `/profile-changes` | own change requests; POST creates one |
| DELETE | `/profile-changes/{requestId}` | cancel own pending request |
| POST | `/payments/onsite` | cash/transfer attestation only |
| GET / POST | `/assignments/{assignmentId}/submissions` | own submission |

## Implementation notes

- Routes are thin wrappers: each one calls the same server module the web app
  uses (`dashboard.server`, `timetable.server`, `courses.server`,
  `fees.server`, `support.server`, `requests-workflow.server`,
  `profile-changes.server`, `onsite-payments.server`, `pdf-docs.server`,
  `id-cards.server`, `attendance.server`). No business rule is duplicated.
- Every query runs through a Supabase client scoped to the caller's own JWT,
  so row-level rules stay the enforcement layer. The service-role key is never
  used by a mobile route.
- Shared code lives in `src/lib/mobile-auth.server.ts` (bearer verification),
  `src/lib/mobile-response.server.ts` (envelopes, error mapping, body parsing)
  and `src/lib/mobile-domain.server.ts` (term/student lookups, camelCase DTOs).

## Contract deviations to confirm

- **PDFs are base64, not signed URLs.** Transcripts, invoices and receipts are
  rendered on demand and never stored, so there is no object to sign a URL for.
  Response shape: `{ filename, contentType: "application/pdf", base64 }`.
- **Profile-change fields** are `full_name_ar`, `full_name_en`, `email`,
  `phone` — the database enum. `address` is not a supported field.
- **Request types** must be one of the configured workflow types; an unknown
  type answers `invalid_input`.
- **Online payments remain frozen**; only the on-site attestation exists.
