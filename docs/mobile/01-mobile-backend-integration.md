# Mobile App ↔ PIU Platform Backend — Integration Guide

Audience: engineers building an iOS/Android (React Native, Flutter, or native) client
against the existing Passion International University platform. Nothing in this guide
requires changing the web app; it documents the backend surface as it exists today and
the small amount of glue a mobile client needs.

---

## 1. The backend at a glance

The platform has **three** callable surfaces. Pick per use case.

| # | Surface | Base | Auth | Use it for |
| --- | --- | --- | --- | --- |
| A | **Cloud Data API** (Postgres + RLS, PostgREST/Storage/Realtime) | `https://<project>.supabase.co` | User JWT (`Authorization: Bearer`) + `apikey` | Auth, direct reads/writes on tables the user may touch, file upload/download, realtime |
| B | **Server functions (RPC)** on the Worker | `https://passionuniversty.lovable.app` | Same user JWT | All business logic: dashboards, enrollment, grading, fees, requests, PDFs, admissions |
| C | **Public HTTP routes** `/api/public/*` and `/api/rag/*` | Same origin as B | Handler-owned (HMAC) / user JWT | Webhooks, cron, and the AI assistant (SSE streaming) |

Golden rule: **never re-implement business rules in the app.** Row-level security
(91 tables, 217 policies) and ~85 database triggers enforce the domain; the mobile
client is a rendering + input layer only. If a call is rejected, that is the system
working.

### Environments

| Environment | Host |
| --- | --- |
| Production | `https://passionuniversty.lovable.app` (also `https://www.piu-syr.education`) |
| Preview | `https://project--<project-id>-dev.lovable.app` |

Ship these as build-time config (`.env` / flavors / schemes), never hardcoded in
screens:

```
PIU_API_BASE_URL=https://passionuniversty.lovable.app
PIU_SUPABASE_URL=https://<project-ref>.supabase.co
PIU_SUPABASE_PUBLISHABLE_KEY=<anon / publishable key>
```

The publishable key is safe in the binary (it is protected by RLS). The service-role
key and any `*_SECRET` value must **never** appear in a mobile build.

---

## 2. Authentication

Use the official Supabase client for your platform
(`@supabase/supabase-js` for React Native, `supabase_flutter`, `supabase-swift`,
`supabase-kt`). It handles refresh-token rotation, which you should not write yourself.

```ts
// React Native
import { createClient } from "@supabase/supabase-js";
import AsyncStorage from "@react-native-async-storage/async-storage";

export const supabase = createClient(PIU_SUPABASE_URL, PIU_SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    storage: AsyncStorage,      // use expo-secure-store / Keychain in production
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,  // no browser URL on mobile
  },
});
```

### 2.1 Sign in / sign up

```ts
const { data, error } = await supabase.auth.signInWithPassword({ email, password });
// data.session.access_token  → the JWT you attach to every backend call
// data.session.refresh_token → managed by the SDK
```

Sign-up creates the account with role **`guest`** and `account_status = 'pending'`.
This is deliberate: an administrator must approve the account and assign the real
role. The app must handle this state (see §4 gating).

### 2.2 Password reset & OAuth

Deep links replace the web redirect URL:

```ts
await supabase.auth.resetPasswordForEmail(email, { redirectTo: "piu://reset-password" });
await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: "piu://auth/callback" } });
```

Register the `piu://` scheme in `Info.plist` / `AndroidManifest.xml` and add the
callback URLs to the backend auth redirect allow-list before shipping.

### 2.3 MFA (TOTP)

Accounts may be enrolled in TOTP. After `signInWithPassword`, check
`supabase.auth.mfa.getAuthenticatorAssuranceLevel()`; if `nextLevel === 'aal2'` and
`currentLevel === 'aal1'`, present a 6-digit challenge screen and call
`mfa.challengeAndVerify({ factorId, code })` before routing into the app.

### 2.4 Session anomaly binding

The backend fingerprints sessions (IP + user-agent class). Send a **stable,
descriptive** `User-Agent` such as `PIU-Mobile/1.4.0 (iOS 18.2; iPhone15,3)` and keep
it constant for the session. A wildly changing UA can trigger a step-up challenge
(the server answers `forbidden` / requests re-auth); handle it by re-authenticating
rather than retrying blindly.

---

## 3. Calling backend logic

### 3.1 Recommended: a thin REST facade

Server functions are exposed by the framework as an internal RPC endpoint
(`POST|GET /_serverFn/<functionId>`) whose ids and payload envelope are **build
artifacts** — they can change when the web app is rebuilt. Do not bind a shipped
mobile binary to them.

The stable, versioned contract for mobile is a small set of HTTP routes added under
`src/routes/api/mobile/v1/*` in this repo. Each is ~10 lines and delegates to the same
`*.server.ts` module the web already uses, so there is zero logic duplication:

```ts
// src/routes/api/mobile/v1/dashboard.ts
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/mobile/v1/dashboard")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { authenticateBearer } = await import("@/lib/mobile-auth.server");
        const auth = await authenticateBearer(request);          // 401 if no/!valid JWT
        if (auth instanceof Response) return auth;
        const { buildDashboard } = await import("@/lib/dashboard.server");
        const body = await buildDashboard({ supabase: auth.supabase, userId: auth.userId }, null);
        return Response.json({ ok: true, data: body });
      },
    },
  },
});
```

Rules for these routes:

- **Not** under `/api/public/*` — that prefix bypasses site auth. Mobile routes must
  verify the bearer token themselves and build an RLS-scoped client from it.
- Validate every input with the existing Zod schemas (`src/lib/*.schemas.ts`) —
  reuse, never re-declare.
- Return the envelope in §3.3 and map thrown `ErrorCode` strings to HTTP status.

### 3.2 Request shape

```
POST /api/mobile/v1/support/tickets HTTP/1.1
Host: passionuniversty.lovable.app
Authorization: Bearer <supabase access_token>
Content-Type: application/json
Accept-Language: ar
User-Agent: PIU-Mobile/1.4.0 (Android 15; Pixel 8)
Idempotency-Key: 6f3c1c0e-...        // required on create/pay actions

{ "subject": "Transcript request", "category": "academic", "priority": "normal", "body": "..." }
```

`Accept-Language: ar|en` drives server-rendered strings, PDF language, and email
language. Arabic is the default locale of the platform.

### 3.3 Response shape

Success:

```json
{ "ok": true, "data": { "...": "domain DTO" } }
```

Paged success:

```json
{ "ok": true, "data": { "items": [], "page": 1, "pageSize": 20, "total": 137 } }
```

Failure — the body always carries one of the platform's eight stable codes; raw SQL
or upstream text is never leaked:

```json
{ "ok": false, "error": { "code": "forbidden", "message": "…safe, translatable…" } }
```

| Code | HTTP | Mobile handling |
| --- | --- | --- |
| `unauthorized` | 401 | refresh token once, then route to Sign in |
| `forbidden` | 403 | inline denial; do not retry |
| `not_found` | 404 | empty state |
| `invalid_input` | 422 | map to field errors |
| `rate_limited` | 429 | back off, show "try again later" |
| `credits_exhausted` | 429 | assistant-only notice |
| `upstream_failed` | 502 | retry affordance |
| `internal_error` | 500 | generic toast + report |

Domain-specific failures arrive as prefixed messages the UI should explain, not dump:
`PREREQUISITES_NOT_MET: <codes>`, `ILLEGAL_TRANSITION: <from> -> <to>`,
`MEDIA_ASSET_MISSING_ALT: <id>`.

### 3.4 A minimal client

```ts
async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const res = await fetch(`${PIU_API_BASE_URL}/api/mobile/v1${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      "Accept-Language": currentLocale,          // "ar" | "en"
      ...(data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {}),
      ...(init.headers ?? {}),
    },
  });
  const body = await res.json();
  if (!body.ok) throw new ApiError(body.error.code, body.error.message, res.status);
  return body.data as T;
}
```

Pair it with TanStack Query (RN) or Riverpod + Dio (Flutter): 60s `staleTime`,
10min cache, retry only on `upstream_failed`/network — never on `forbidden`.

---

## 4. Domain endpoints to expose (mapped to existing modules)

Every row below already exists as server logic; the mobile route is a wrapper.

| Area | Suggested route | Method | Backed by |
| --- | --- | --- | --- |
| Account status | `/me` | GET | `accounts.server.ts` |
| Dashboard KPIs | `/dashboard` | GET | `dashboard.functions.ts` |
| Global search | `/search?q=` | GET | `search.functions.ts` |
| Courses / roster | `/courses`, `/courses/:id` | GET | `courses.functions.ts` |
| Student record | `/students/:id` | GET | `student-record.functions.ts` |
| Course selection (Mufadala) | `/course-selection`, `/course-selection/submit` | GET/POST | `mufadala.functions.ts` |
| Enrolment + degree audit | `/curriculum/audit`, `/curriculum/enroll` | GET/POST | `curriculum.functions.ts` |
| Attendance | `/attendance/:sessionId` | GET/POST | `attendance.functions.ts` |
| Gradebook | `/grades`, `/grading/queue` | GET/POST | `grading.functions.ts` |
| Exams | `/exams/:id/attempt`, `/submit` | POST | `exams.functions.ts`, `proctoring.functions.ts` |
| Timetable / calendar | `/timetable`, `/calendar` | GET | `timetable.*`, `calendar.functions.ts` |
| Fees & invoices | `/fees`, `/fees/invoices/:id` | GET | `fees.functions.ts` |
| On-site payment attestation | `/payments/onsite` | POST | `onsite-payments.functions.ts` |
| Requests (FSM) | `/requests`, `/requests/:id/decide` | GET/POST | `requests-workflow.functions.ts` |
| Support tickets | `/support/tickets`, `/:id/reply` | GET/POST | `support.functions.ts` |
| Admissions | `/admissions/application` | GET/POST | `admissions-workflow.functions.ts` |
| Instructor intake | `/intake/application` | GET/POST | `intake.functions.ts` |
| ID card / PDFs | `/id-card`, `/documents/:kind` | GET | `id-cards.*`, `pdf-docs.functions.ts` |
| Notifications | `/notifications` | GET/PATCH | `messaging.functions.ts` |
| Profile change request | `/profile/change-requests` | GET/POST | `profile-changes.functions.ts` |
| GDPR export/delete | `/privacy/export`, `/privacy/delete` | POST | `gdpr.functions.ts` |

**Online payments are frozen.** `payments.functions.ts` and
`POST /api/public/payments/shamcash` answer `forbidden` / `503 provider_disabled`
until the feature flag flips. Ship the fees screens read-only plus the on-site
attestation flow; keep the online-checkout screen behind a remote flag.

### 4.1 Roles and gating

Roles live in a dedicated `user_roles` table (never on the profile), with a hard
maximum of **two roles per user**. Two founder accounts hold irrevocable role-admin
rights; an `admin` role grant does not confer them.

App routing gate, in order:

1. no session → **Auth** stack
2. `account_status = 'pending'` (or role `guest`) → **Pending approval** screen
   (read-only; show the WhatsApp contact `+963 952 800 014`)
3. `account_status = 'rejected'/'suspended'` → blocked screen
4. approved → role-shaped tab bar (student / teacher / staff-by-department /
   finance / registry / admin)

Never decide permissions from locally cached role values alone — always re-read
`/me` on cold start and after resume; the server re-checks anyway.

---

## 5. Files (Storage)

Buckets: `media` (public-ish, RLS-scoped), `private-docs`, `avatars`, `submissions`.

Upload directly with the Supabase SDK — do **not** proxy bytes through the Worker:

```ts
const path = `${userId}/national-id.jpg`;                 // ownership prefix is enforced
await supabase.storage.from("private-docs").upload(path, file, { upsert: true });
```

Two hard rules taken from the backend's validators:

- Private documents **must** live under `private-docs/{userId}/…`. Traversal
  (`..`) and double slashes are rejected server-side.
- Read private files with a signed URL (`createSignedUrl`, short TTL); never assume a
  public URL exists.

Generated PDFs (transcript, invoice, ID card) come back as base64 or a signed URL from
the document endpoints — render with a native PDF viewer, and cache to the app's
private directory only.

---

## 6. Realtime and notifications

Realtime is scoped: financial tables are **not** broadcast, and private channels are
authorised server-side. Subscribe only to what the docs allow (notifications, ticket
threads, request stage changes):

```ts
supabase.channel(`notifications:${userId}`)
  .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
      (p) => showLocalNotification(p.new))
  .subscribe();
```

Push notifications are **not** wired today. To add them: store the device token in a
`device_tokens` table (RLS: owner only) via a mobile route, then fan out from the
existing `notifyAndEmail` path in `src/lib/notifications.server.ts`. Approval,
rejection, grade release, invoice issued, and request-stage changes are the natural
first triggers — they already emit in-app notifications and email.

---

## 7. AI assistant (streaming)

Endpoint: `POST {BASE}/api/rag/chat`, bearer-authenticated, allow-listed paths only:

| Path | Methods |
| --- | --- |
| `/api/rag/chat` | POST |
| `/api/rag/conversations`, `/conversations/:id` | GET |
| `/api/rag/knowledge-base/documents[…]` | GET/POST/DELETE (knowledge-base managers only) |

Only approved users holding an assistant-eligible role may call it; guests get
`forbidden`. A per-user daily quota (120 requests) returns `rate_limited`, and model
quota returns `credits_exhausted`.

The response is **SSE**: token events, then a final event carrying
`conversationId` and `sources[]` (citations). React Native's `fetch` does not stream —
use `react-native-sse` or `expo/fetch`; Flutter can use `http.Client().send` and read
the byte stream. Render citations as chips; sources are knowledge-base metadata, never
raw storage URLs.

---

## 8. Offline, caching, security checklist

- Cache read-only content (timetable, course catalogue, notifications) with a
  timestamp; never cache grades, invoices, or PII beyond the session.
- Store the session in Keychain / EncryptedSharedPreferences (`expo-secure-store`),
  not plain `AsyncStorage`, in production builds.
- Enable certificate pinning for the API host; disable it for preview builds only.
- Screenshot-block the ID card and transcript screens (`FLAG_SECURE` on Android).
- Wipe cache + storage on sign-out and on `unauthorized` after a failed refresh.
- Send an `Idempotency-Key` on every create/pay/submit action; the backend already
  dedupes tickets, checkout attempts, and webhook events on it.
- Do not log request bodies containing national ID, phone, or document paths.

---

## 9. Suggested build order

1. Config + Supabase client + secure session storage
2. Auth (sign in, sign up, reset, MFA, deep links) and the `/me` gate
3. Mobile REST facade in this repo (`/api/mobile/v1/*`), starting with `/me` and `/dashboard`
4. Role-shaped shell: tabs, RTL/Arabic-first layout, notifications
5. Student core: timetable, courses, grades, fees (read-only), ID card
6. Actions: requests, support tickets, course selection, profile change requests
7. Staff/teacher: attendance, grading queue, approvals
8. Assistant (SSE), then push notifications
9. Online payments — only after the freeze is lifted

Design and visual rules for all of the above live in
[`02-mobile-design-reference.md`](./02-mobile-design-reference.md).
