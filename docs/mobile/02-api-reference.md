# 2 — API reference — `/api/mobile/v1`

Generated 2026-09-14 by reading every file in `src/routes/api/mobile/v1/`. If an
endpoint is not listed here, it does not exist.

All requests: `Authorization: Bearer <access_token>`, optional
`Accept-Language: ar|en` (Arabic default), `Idempotency-Key` on creating POSTs.
All responses use the envelope in [`01-backend-integration.md`](01-backend-integration.md).

## Account

| Method | Path | Returns |
| --- | --- | --- |
| GET | `/me` | `id, email, fullName?, phone?, nationalIdOnFile, accountStatus, roles[]` |

## Home, timetable, courses

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/dashboard` | `{ term, dashboard }` — the same widgets the portal home shows |
| GET | `/timetable?termId=` | `{ term, termId, entries[] }`; no active term → `not_found` |
| GET | `/courses?scope=current\|all&termId=` | `{ term, items[{ enrollmentId, termId, course }] }` |
| GET | `/courses/{courseId}` | Course overview; not enrolled → `forbidden` |
| GET | `/courses/{courseId}/materials` | See [`03-course-materials.md`](03-course-materials.md) |
| GET | `/courses/{courseId}/materials/{materialId}/download` | Signed or external URL |

## Study

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/grades` | Own grade history; unreleased results are absent |
| GET | `/attendance` | Own attendance records |
| GET | `/assignments/{assignmentId}/submissions` | `{ submission: … \| null }` |
| POST | `/assignments/{assignmentId}/submissions` | `{ content?, fileUrl? }` — at least one required |

## Money (online payment is frozen)

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/fees` | `{ balance, invoices[], payments[] }` |
| GET | `/fees/invoices/{invoiceId}` | `{ invoice (with lines), payments (with receipts) }` |
| POST | `/payments/onsite` | Declares a cash/transfer payment for finance to confirm. Not a payment. |

## Documents

| Method | Path | Returns |
| --- | --- | --- |
| POST | `/documents/transcript` | Own transcript PDF as base64 |
| POST | `/documents/invoices/{invoiceId}` | Invoice PDF as base64 |
| POST | `/documents/receipts/{receiptId}` | Receipt PDF as base64 |
| GET | `/id-card` | Own student card data |

## Services and messages

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/requests` | Own requests only |
| POST | `/requests` | `{ type, title, description?, metadata? }`; send `Idempotency-Key` |
| GET | `/support/tickets?status=&page=&pageSize=` | Own tickets, paged |
| POST | `/support/tickets` | Creates a ticket; replay-safe |
| GET | `/support/tickets/{ticketId}` | Ticket thread |
| POST | `/support/tickets/{ticketId}` | `{ body }` — reply as the requester |
| GET | `/profile-changes?status=pending` | Own change requests |
| POST | `/profile-changes` | Requests a profile correction for staff review |
| DELETE | `/profile-changes/{requestId}` | Cancels own pending request |
| GET | `/notifications?page=&pageSize=&unreadOnly=true` | Paged list |
| PATCH | `/notifications` | `{ all: true }` or `{ ids: [uuid…] }` → mark read |

## Not implemented, by decision

- Assignment listing per course as a separate endpoint (read them from the
  course overview).
- Anything belonging to staff, admin, exams or online payment.
- National ID reveal.

If the app needs a new endpoint, it is added here as a wrapper over the existing
server module — never as new business logic inside the app.
