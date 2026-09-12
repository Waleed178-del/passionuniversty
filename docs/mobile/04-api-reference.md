# Mobile API Reference — `/api/mobile/v1/*`

Definitive request/response contract for the mobile client. Generated from the
live route files under `src/routes/api/mobile/v1/` and the domain modules they
delegate to. If this file and `docs/API-REFERENCE.md` disagree, this file wins
for mobile.

- Base URL (production): `https://passionuniversty.lovable.app`
- Base URL (QA preview): `https://project--52f418b1-6eab-4300-af2f-22e87812493a-dev.lovable.app`
- Prefix: `/api/mobile/v1`

---

## 1. Conventions

### Headers

| Header | Required | Notes |
| --- | --- | --- |
| `Authorization: Bearer <supabase_access_token>` | yes, every route | Must be a 3-part JWT from the Supabase SDK. No route is public. |
| `Accept-Language: ar` \| `en` | recommended | Arabic is the default for anything not starting with `en`. Selects localized names and error messages. |
| `Content-Type: application/json` | on writes | Bodies are JSON only. |
| `Idempotency-Key: <uuid>` | optional, writes | Honoured by `POST /requests` (as correlation id) and `POST /support/tickets`. |

The token is verified server-side and a Supabase client scoped to that JWT does
every read and write, so row-level rules remain the enforcement layer. The
service-role key is never used by these routes.

### Envelopes

Success — always HTTP 200:

```json
{ "ok": true, "data": { } }
```

Failure:

```json
{ "ok": false, "error": { "code": "forbidden", "message": "لا تملك صلاحية هذا الإجراء." } }
```

`internal_error` additionally carries `error.ref` (a UUID) and repeats it in the
message as `(ref: …)`. Show the message verbatim and surface the ref — support
searches by it.

| `code` | HTTP | Meaning / app behaviour |
| --- | --- | --- |
| `unauthorized` | 401 | Missing/invalid/expired token → refresh, then sign out. |
| `forbidden` | 403 | Rule refused it (not enrolled, not a student, not allowed). Show the message; do not retry. |
| `not_found` | 404 | Row absent or invisible to the caller. |
| `invalid_input` | 422 | Body failed validation. |
| `rate_limited` | 429 | Back off and retry. |
| `credits_exhausted` | 429 | Quota exhausted. |
| `upstream_failed` | 502 | External service down; retry later. |
| `internal_error` | 500 | Unexpected; show ref. |

Every path answers JSON, including crashes — never parse HTML from these routes.

### Lists and pagination

Paginated endpoints (`/notifications`, `/support/tickets`) return:

```json
{ "items": [], "page": 1, "pageSize": 20, "total": 0 }
```

Query params: `page` (1–500, default 1), `pageSize` (5–50, default 20). Other
list endpoints return `{ "items": [] }` without paging.

### Casing

Facade-shaped payloads are camelCase. Payloads passed straight through from
existing domain modules (dashboard widgets, course overview, timetable entries,
attendance, ID card, support thread, profile-change rows) keep their original
`snake_case` database field names. Each endpoint below says which it is.

### Localized names

Where the facade maps a row, `title` / `name` is already resolved for the
requested locale (with the other language as fallback). Pass-through payloads
expose `*_ar` / `*_en` pairs and the app picks.

---

## 2. Account

### `GET /me`

Called first, after every sign-in. Shaped by the facade.

```json
{
  "ok": true,
  "data": {
    "id": "uuid",
    "email": "student@example.com",
    "fullName": "…",
    "phone": "+963…",
    "nationalIdOnFile": true,
    "accountStatus": "approved",
    "roles": ["student"]
  }
}
```

- `accountStatus` is one of `guest` | `approved` | `rejected`. **Only `approved`
  unlocks the app**; `guest` → pending screen, `rejected` → rejected screen. A
  missing profile row is reported as `pending`, treat it like `guest`.
- `fullName` and `phone` are omitted when unset.
- `nationalIdOnFile` is a boolean by design. There is no mobile endpoint that
  returns a National ID — every reveal is server-logged and web-only. Do not
  cache or request it.
- `roles` drives navigation; a user may hold several.

---

## 3. Dashboard

### `GET /dashboard`

```json
{
  "term": { "id": "uuid", "name": "…", "startDate": "2026-09-01", "endDate": "2027-01-15" },
  "dashboard": {
    "role": "student",
    "availableRoles": ["student"],
    "term": { "id": "uuid", "name_ar": "…", "name_en": "…", "start_date": "…", "end_date": "…" },
    "widgets": [{ "type": "next_class", "data": {}, "updatedAt": "ISO" }]
  }
}
```

- `dashboard.role` is the highest-privilege dashboard the caller's roles allow;
  `availableRoles` is the full set (`student`, `teacher`, `registrar`, `dean`,
  `department_head`, `staff`).
- `widgets` is an ordered, role-dependent array. `type` selects the card,
  `data` is widget-specific and may gain fields — render unknown `type` values
  as nothing, never crash.
- The outer `term` is facade-shaped; `dashboard.term` is the raw row. Prefer
  the outer one.

---

## 4. Academics

### `GET /courses`

Query: `scope=current` (default) | `all`, `termId=<uuid>` (overrides the active
term when `scope` is not `all`).

```json
{
  "term": { "id": "uuid", "name": "…", "startDate": "…", "endDate": "…" },
  "items": [
    {
      "enrollmentId": "uuid",
      "termId": "uuid",
      "course": { "id": "uuid", "code": "CS101", "title": "…", "credits": 3 }
    }
  ]
}
```

There is **no** `status` field on these items. Do not read one.

### `GET /courses/{courseId}`

Pass-through `CourseOverview` (snake_case inside the nested rows). `403
forbidden` when the caller is neither enrolled, instructor, nor staff.

```json
{
  "course": {}, "term": {}, "instructors": [], "enrollmentCount": 0,
  "viewer": { "isStaff": false, "isInstructor": false, "isEnrolled": true, "studentId": "uuid" },
  "lessons": [], "assignments": [], "exams": [],
  "grades": { "categories": [], "enrollment": {} },
  "announcements": []
}
```

Use `viewer` to decide which actions to show. `exams[].window_open` indicates
whether an exam is currently open; exams themselves stay on the web unless the
proctoring calls are replicated exactly.

### `GET /grades`

```json
{ "items": [ {
  "enrollmentId": "uuid",
  "course": { "id": "uuid", "code": "CS101", "title": "…", "credits": 3 },
  "termId": "uuid",
  "released": true,
  "score": 88,
  "letter": "B+"
} ] }
```

`score` and `letter` are `null` whenever `released` is false. Never infer a
grade from anything else.

### `GET /timetable`

Query: `termId` (defaults to the active term; `404 not_found` when none).

```json
{
  "term": { "id": "uuid", "name": "…", "startDate": "…", "endDate": "…" },
  "termId": "uuid",
  "entries": [ {
    "meeting": {},
    "sessionType": "lecture",
    "notes": null,
    "sectionNumber": 1,
    "offeringCapacity": 40,
    "course": { "code": "CS101", "title_ar": "…", "title_en": "…" },
    "room": { "roomNumber": "B-201", "capacity": 60, "buildingCode": "B" }
  } ]
}
```

`entries` covers what the caller is enrolled in **and** what they teach, so one
call serves both roles. `meeting` carries day/time fields from
`timetable.server`; render `room: null` as "online / unassigned".

### `GET /attendance`

```json
{
  "overall": { "present": 0, "absent": 0, "late": 0, "excused": 0, "total": 0, "attendanceRate": 0 },
  "courses": [ { "courseId": "uuid", "course": { "code": "…", "title_ar": "…", "title_en": "…" }, "stats": {} } ]
}
```

`courses` is sorted worst attendance first. Stats are computed server-side; do
not recompute the rate.

### Assignments

`GET /assignments/{assignmentId}/submissions` — the caller's own submission:

```json
{ "submission": { "id": "uuid", "assignment_id": "uuid", "content": "…", "file_url": "…",
  "score": 18, "feedback": "…", "submitted_at": "ISO", "graded_at": "ISO" } }
```

`submission` is `null` when nothing has been submitted.

`POST /assignments/{assignmentId}/submissions`

```json
{ "content": "text ≤20000 chars", "fileUrl": "https://… ≤2000 chars" }
```

At least one of the two is required (`422` otherwise). `fileUrl` must be a URL
you obtained by uploading to storage first. Response:

```json
{ "id": "uuid", "assignment_id": "uuid", "submitted_at": "ISO" }
```

Late/closed windows and re-submission limits are refused by the database as
`403 forbidden` — show the message.

---

## 5. Fees and payments

### `GET /fees`

```json
{
  "balance": { "billed": 1200000, "paid": 400000, "outstanding": 800000, "currency": "SYP" },
  "invoices": [ {
    "id": "uuid", "invoiceNumber": "INV-…", "status": "issued", "currency": "SYP",
    "subtotalAmount": 0, "discountAmount": 0, "totalAmount": 0, "paidAmount": 0,
    "issuedAt": "ISO", "dueAt": "ISO",
    "lines": [ { "id": "uuid", "description": "…", "quantity": 1, "unitAmount": 0, "lineTotal": 0 } ]
  } ],
  "payments": [ {
    "id": "uuid", "invoiceId": "uuid", "amount": 0, "currency": "SYP",
    "method": "cash", "paymentDate": "ISO", "status": "confirmed",
    "receipt": { "id": "uuid", "receiptNumber": "RCP-…", "balanceAfter": 0, "generatedAt": "ISO" }
  } ]
}
```

`balance` excludes `draft` and `cancelled` invoices. `receipt` is `null` until
finance confirms the payment. Amounts are numbers in the invoice currency —
format per locale, never assume SYP.

### `GET /fees/invoices/{invoiceId}`

`{ "invoice": {…same shape as above…}, "payments": [ … ] }`. `404 not_found`
when the invoice is not the caller's.

### `POST /payments/onsite`

Declares a cash/bank-transfer payment that finance still has to verify. **Online
payment is frozen platform-wide — do not build a card/wallet flow.**

```json
{ "invoiceId": "uuid", "amount": 250000, "method": "cash", "reference": "optional ≤200" }
```

`method` is `cash` | `bank_transfer`. Response is a domain result, not an
envelope error, so check `data.ok`:

```json
{ "ok": true, "paymentId": "uuid" }
{ "ok": false, "reason": "exceeds_outstanding", "outstanding": 800000 }
```

`reason` values: `not_a_student`, `not_found`, `invoice_not_payable`,
`nothing_due`, `exceeds_outstanding`, `claim_already_pending`. Map each to its
own message; `claim_already_pending` means a declaration is already awaiting
finance, so block a second submit.

### Documents (PDF)

All three are `POST` (they generate bytes) and return base64, not a URL:

| Route | Returns |
| --- | --- |
| `POST /documents/transcript` | The caller's own transcript |
| `POST /documents/invoices/{invoiceId}` | Invoice PDF |
| `POST /documents/receipts/{receiptId}` | Receipt PDF |

```json
{ "filename": "transcript-….pdf", "contentType": "application/pdf", "base64": "JVBERi0…" }
```

Write the decoded bytes to a temp file and hand them to the OS viewer/share
sheet. Do not keep them in memory or cache them on disk after viewing —
transcripts and invoices are personal data. Emailed invoices and receipts
deliberately contain a download link rather than an attachment; this endpoint is
that download.

### `GET /id-card`

Pass-through:

```json
{
  "card": { "id": "uuid", "card_number": "…", "issued_at": "ISO", "expires_at": "ISO" },
  "student": {
    "id": "uuid", "student_number": "…",
    "full_name_ar": "…", "full_name_en": "…",
    "program_code": "…", "program_name_ar": "…", "program_name_en": "…"
  }
}
```

Both keys are `null` when the caller has no student record or no active card
(revoked cards are never returned). Render the card client-side from these
fields; no PDF endpoint is exposed to mobile.

---

## 6. Requests, support, profile changes

### `GET /requests`

```json
{ "items": [ {
  "id": "uuid", "type": "document_request", "title": "…", "description": "…",
  "status": "pending", "currentStage": "registry", "dueAt": "ISO", "createdAt": "ISO"
} ] }
```

Only the caller's own requests — staff queues stay on the web.

### `POST /requests`

```json
{ "type": "document_request", "title": "…", "description": "optional ≤4000", "metadata": {} }
```

`type` 2–60 chars, `title` 4–200. Send `Idempotency-Key`; it is stored as the
correlation id. The response is the full created request in the shape above —
all fields populated, so render the confirmation from it directly.

### `GET /support/tickets`

Query: `page`, `pageSize`, `status` (`all` default, or a ticket status). Paged
envelope; items:

```json
{ "id": "uuid", "subject": "…", "category": "technical", "priority": "normal",
  "status": "open", "createdAt": "ISO", "lastActivityAt": "ISO" }
```

### `POST /support/tickets`

```json
{ "subject": "≥4 chars", "category": "other", "priority": "normal",
  "body": "≥4 chars ≤4000", "idempotencyKey": "8–64 chars" }
```

`category`/`priority` default server-side. `idempotencyKey` may instead be sent
as the `Idempotency-Key` header; a partial unique index absorbs a double submit,
so a replay returns the same ticket rather than a duplicate. Response: the
mapped ticket (same fields as the list item).

### `GET /support/tickets/{ticketId}`

```json
{ "ticket": { "…": "raw row", "requester": {}, "assignee": null },
  "messages": [ { "…": "raw row", "author": {} } ],
  "isAgent": false }
```

Messages arrive oldest-first, max 500. Internal notes are filtered out by the
database for non-agents; do not build a notes UI in the app.

### `POST /support/tickets/{ticketId}`

`{ "body": "1–4000 chars" }` → the appended message row. Mobile callers are
always requesters; `internalNote` is forced to false.

### `GET /profile-changes`

Query: `status` (default `pending`, or `all` / a status). Returns the caller's
own change requests as raw rows (`id`, `field`, `current_value`,
`requested_value`, `reason`, `status`, `created_at`, …) with `holder: null`.

### `POST /profile-changes`

```json
{ "field": "phone", "requestedValue": "…", "reason": "optional ≤500" }
```

`field` is one of `full_name_ar`, `full_name_en`, `email`, `phone`. Errors from
the domain module surface as envelope codes: unchanged value → `invalid_input`
(`no_change`), an existing open request for that field → `invalid_input`
(`already_pending`). Only one open request per field is possible. The app never
writes profile fields directly — this queue is the only path.

### `DELETE /profile-changes/{requestId}`

Withdraws the caller's own pending request → `{ "id": "uuid" }`. `404` when it
is not pending or not theirs.

---

## 7. Notifications

### `GET /notifications`

Query: `page`, `pageSize`, `unreadOnly=true`. Paged envelope; items:

```json
{ "id": "uuid", "title": "…", "message": "…", "link": "/fees",
  "sourceSystem": "fees", "read": false, "createdAt": "ISO" }
```

`total` is the exact count for the current filter — use it for the unread badge
with `unreadOnly=true&pageSize=5`.

### `PATCH /notifications`

```json
{ "all": true }
{ "ids": ["uuid", "…"] }
```

1–200 ids. Returns `{ "updated": true }`. Only unread rows are touched.

---

## 8. Realtime, storage, offline

- Realtime uses `postgres_changes` on tables the caller can already read
  (notifications, announcements). There are no broadcast or presence channels —
  do not subscribe to any.
- File uploads and downloads go through the Supabase storage SDK with the
  caller's session; ask for a signed URL rather than proxying private bytes
  through these routes.
- Offline is **read-only**: cache list and detail payloads for display. Never
  queue writes for payments, attendance, grades, exams or submissions.

---

## 9. Deliberately absent

Not exposed to mobile, by design — do not add client workarounds:

- Any staff/admin capability: request queues, gradebook entry, attendance
  marking, finance confirmation, admissions triage, timetable editing.
- National ID retrieval, health and disability data (blocked backend-wide).
- Online payment initiation (frozen).
- Exam taking and proctoring endpoints.
- Assignment listing independent of a course (read `courses/{id}.assignments`).

---

## 10. Route index

| Method | Path | Auth scope |
| --- | --- | --- |
| GET | `/me` | any signed-in user |
| GET | `/dashboard` | any signed-in user |
| GET | `/courses` | student |
| GET | `/courses/{courseId}` | enrolled / instructor / staff |
| GET | `/grades` | student |
| GET | `/timetable` | student or teacher |
| GET | `/attendance` | student |
| GET, POST | `/assignments/{assignmentId}/submissions` | student |
| GET | `/fees` | student |
| GET | `/fees/invoices/{invoiceId}` | invoice owner |
| POST | `/payments/onsite` | student |
| POST | `/documents/transcript` | student (own) |
| POST | `/documents/invoices/{invoiceId}` | invoice owner |
| POST | `/documents/receipts/{receiptId}` | receipt owner |
| GET | `/id-card` | student |
| GET, POST | `/requests` | any signed-in user |
| GET, POST | `/support/tickets` | any signed-in user |
| GET, POST | `/support/tickets/{ticketId}` | ticket participant |
| GET, POST | `/profile-changes` | any signed-in user |
| DELETE | `/profile-changes/{requestId}` | request owner |
| GET, PATCH | `/notifications` | any signed-in user |
