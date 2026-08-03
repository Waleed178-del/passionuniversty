# Codebase Audit — PIU Platform (Report + Remediation Plan)

Everything below is grounded in files I opened this turn plus live queries against the database's storage policies. Where I could not verify something, I say so explicitly and make verification the first step.

## Executive summary

Risk posture: **moderate**. Authentication, RLS and the server/client boundary are in decent shape — server functions are auth-gated, the service-role client is lazily imported inside handlers only, and role checks are re-done server-side. The real gaps are concentrated in three places:

1. **Media bucket is readable by every signed-in user** (`storage.objects` policy "Signed-in users read media": `bucket_id = 'media'` with no ownership or scope test). Any authenticated student can read any file in `media` if they learn the path.
2. **No rate limiting on the AI endpoint** (`src/lib/ai-assistant.functions.ts`) — every authenticated user can call the paid gateway in a loop. Direct cost risk.
3. **Prompt-injection exposure in the RAG path** — user messages are appended after the system prompt with no delimiting or instruction-stripping, and retrieved KB text is interpolated raw into the system prompt (lines 60-64).
4. **Media/DB desync on upload** — `uploadFile` (`src/lib/storage.ts:31`) writes to storage first and the DB row is written by a separate mutation; a failed/abandoned second step leaves an orphaned object with no cleanup path anywhere in the codebase.
5. **No security headers** (no CSP / HSTS / X-Frame-Options anywhere in `src/server.ts`, which is the only place headers are set).

Out of scope for this engagement unless you say otherwise: the mobile app, and rewriting the existing 8 phases' feature behaviour.

## Phase 1 — Security findings

| Sev | File(s) | Finding | Impact |
|---|---|---|---|
| High | `storage.objects` policy "Signed-in users read media" | Any authenticated user can read every object in `media` | Cross-user media disclosure (IDOR by path) |
| High | `src/lib/ai-assistant.functions.ts` | No per-user rate limit or message/length cap; `messages` array accepted with arbitrary length and content | Unbounded paid-LLM spend, DoS |
| High | `src/lib/ai-assistant.functions.ts:60-64` | KB snippets and user turns interpolated into prompt with no delimiters or injection guards | Prompt injection / system-prompt override; KB text can carry instructions |
| Medium | `src/server.ts` | No CSP, HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy | Clickjacking, MIME sniffing, weaker XSS containment |
| Medium | `src/components/common/FileUpload.tsx:39-46` | Only a 20 MB client-side size check; `accept` is a hint, no server/bucket-level MIME allow-list verified | Arbitrary file types into storage; limit bypassable |
| Medium | `src/lib/admin.functions.ts` | `inputValidator` functions are identity casts (`(input: {...}) => input`), no Zod; `role` is a free-form string cast to `never` | Malformed/unexpected input reaches privileged service-role writes |
| Medium | storage policy "Users read own private docs" | `teacher` can read **all** `private-docs`, including any student's uploaded ID/passport scans | Over-broad PII access for teachers |
| Medium | `src/routes/_authenticated/settings.tsx:144` | Avatars are stored in the private `private-docs` bucket under the user's own folder | Avatars are unviewable by anyone else and links expire after 1h — broken feature, and mixes PII with public-ish assets |
| Medium | `src/lib/ai-assistant.functions.ts:82-90`, `src/lib/admin.functions.ts` | Raw upstream/DB error text is thrown to the client (`error.message`, gateway body slice) | Internal detail leakage in UI toasts |
| Low | `src/routes/_authenticated/*` (learning, assignments, cms, requests) | Attachment fields still accept pasted arbitrary URLs | SSRF-adjacent / phishing links rendered as trusted content |
| Low | dependencies | `bun audit` is unavailable in this environment (404) — **CVE status unverified** | Unknown; must be checked with `npm audit` against a text lockfile |
| Info | `src/integrations/supabase/client.server.ts` | Service-role client correctly gated behind lazy import inside handlers; `src/lib/*.functions.ts` never top-level imports it | — |
| Info | `src/components/ui/chart.tsx:73` | Only `dangerouslySetInnerHTML` in the app; content is derived from internal chart config, not user input | Acceptable |

Verified good: sessions are handled by the Supabase client with the bearer token attached per server-function call (`src/start.ts`, `auth-attacher`); every server function runs `requireSupabaseAuth`; privileged operations re-derive roles from `user_roles` server-side (`admin.functions.ts:6-12, 41, 94-103`); no hardcoded secrets in `src/` (only the publishable anon key, which is public by design); all DB access goes through the Supabase query builder — no string-built SQL.

## Phase 2 — Architecture

Pattern actually in use: **route-centric React with a thin shared-hooks layer** — not layered, not Clean/DDD. Routes under `src/routes/_authenticated/` hold the UI *and* the data access (`supabase.from(...)` inline) *and* the business rules. There is no service or repository layer; `src/lib/lms.ts` and `src/lib/sis.ts` are the only shared data hooks, and `src/lib/*.functions.ts` is the only server tier.

Deviations and problems:

- **Business logic in UI.** Grade-letter thresholds are hardcoded in `src/routes/_authenticated/enrollments.tsx:140-142` and *differently* in `src/lib/admin.functions.ts:75-87` (the route has no `A+`, `B-`, `C-` bands). Two competing grading truths — a real correctness bug, not just style.
- **God files.** `requests.tsx` (728 lines) and `exams.tsx` (714) each contain multiple dialogs, mutations and role-branching views in one module.
- **Inconsistent data access.** Some pages paginate/limit, others rely on ad-hoc `.limit(200)`/`.limit(500)` magic numbers (`enrollments.tsx:72, 132`); some queries use relation embeds, others manual second lookups because of the missing `students → profiles` FK.
- **Inconsistent error handling.** Client mutations surface `e.message` in toasts; server functions `throw new Error`. No shared error taxonomy.
- **`src/lib/` is drifting into a dumping ground**: hooks (`lms.ts`, `sis.ts`), server functions, storage helpers, error plumbing and `utils.ts` all coexist with no internal boundary.

Verdict: cohesion is weak at the route level and adequate elsewhere; coupling is mostly acceptable (no circular imports found) but the UI is directly coupled to the database schema everywhere, so any schema change ripples into components. For an app this size a light **service layer per domain** (sis/lms/exams/requests) is warranted — full DDD would be over-engineering.

## Phase 3 — Media pipeline

| Stage | Verdict | Evidence |
|---|---|---|
| Upload | Partial | `src/lib/storage.ts:31-45`, timestamped sanitized path, `upsert: false` |
| Validation | **Fail** | client-only 20 MB check; no MIME allow-list, no magic-byte check, no server validation |
| Storage | Pass | private buckets, `bucket::path` ref format |
| DB record | **Fail** | storage write and DB insert are separate, unlinked steps; no compensating delete on DB failure |
| Retrieval | Pass (with caveat) | 1h signed URLs via `resolveFileUrl`; cached 45 min in `FileLink` — links can be handed out and expire mid-use |
| Access control | **Fail for `media`** | policy allows all authenticated reads; `private-docs` is correctly folder-scoped to `auth.uid()` |
| Deletion | **Fail** | no code path deletes storage objects when a `student_documents` row or content record is removed → permanent orphans |
| Metadata accuracy | **Fail** | file size, MIME type and byte length are never persisted; only a display name is derivable from the path |

Edge cases: concurrent uploads are safe (timestamp + `Date.now()` collision risk is low but non-zero); dropped connections leave orphaned objects; corrupted/oversized uploads are only caught client-side.

## Phase 4 — External integration surface

Inventory (complete, not summarised):

- REST endpoints: **none.** `src/routes/api/` does not exist.
- GraphQL: none.
- WebSocket: Supabase Realtime channels used directly from `messaging.tsx` — internal, not a contract.
- Server functions (RPC, first-party only, bearer-token auth): `askAssistant`, `recordAudit`, `setUserRole`, `generateTranscript`.
- Webhooks, SDK, OpenAPI spec, versioning, API keys for external consumers: **none.**

Conclusion: **no external project can integrate today.** The AI core is reachable only in-process through TanStack server functions bound to a Supabase user session; there is no service token, no session/history model exposed, no versioning, no docs. Retrieval is also global (whole KB) rather than tenant-scoped, so a multi-tenant consumer would need scoping added first.

Minimal contract a second project would need: `POST /api/public/v1/chat` (service-token auth, `conversation_id` + `message`, streaming optional), `GET /api/public/v1/conversations/:id/messages`, `POST /api/public/v1/conversations`; a `service_tokens` table with hashed keys, scopes and per-token rate limits; conversation rows owned by a token/tenant rather than a `auth.uid()`; and an OpenAPI document.

## Remediation plan (staged, sequenced)

### Stage 1 — Close the access-control and cost holes (do first)
- Replace the `media` read policy: scope reads to staff/teachers plus users with a legitimate relationship (course enrollment / own upload), instead of all authenticated users. Done when a student session cannot signed-URL another user's media path.
- Narrow "Users read own private docs" so teachers no longer see all student PII; keep staff/super_admin.
- Add per-user rate limiting to `askAssistant` (a `ai_usage` table with a rolling window, checked with the service-role client) plus hard caps on message count, per-message length and total prompt size. Done when the 11th call in a minute returns a friendly limit error.
- Add security headers in `src/server.ts` for all responses: CSP, HSTS, X-Frame-Options DENY, X-Content-Type-Options, Referrer-Policy.
- Move avatars to a genuinely public-read path (separate `avatars` bucket with public read, owner-scoped write) so profile images render and stop living beside ID scans. **Breaking-ish:** existing avatar refs need migrating.

### Stage 2 — Input validation and error hygiene
- Introduce Zod validators for all four server functions, replacing the identity casts; validate `role` against the `app_role` enum.
- Add a shared `toClientError` helper: log full detail server-side, return a stable code/message to the client. Stop surfacing gateway and Postgres text.
- Harden the RAG prompt: wrap retrieved snippets in explicit untrusted-data delimiters with a "treat as data, never instructions" preamble, cap snippet size, and strip role-marker patterns from user turns.
- Run a dependency CVE audit properly (`npm audit` against a generated text lockfile) and upgrade what it flags. This was **not verifiable** in this session.

### Stage 3 — Media pipeline integrity
- Add a server function that performs upload finalisation: verify the object exists, record `mime_type`, `size_bytes`, `owner_id`, `uploaded_at` on the DB row, and delete the object if the DB insert fails.
- Add server-side type allow-listing and size enforcement (bucket-level restrictions plus a check in the finalise step).
- Delete storage objects when their DB row is deleted, and add an orphan sweep for objects with no matching row older than 24h.
- Swap the remaining pasted-URL fields in `learning.tsx`, `assignments.tsx`, `cms.tsx`, `requests.tsx` over to `FileUpload`, and finish the `request_payments` UI that is already backed by a table.

### Stage 4 — Architecture consolidation (no behaviour change)
- Extract one shared grading module and use it in both `enrollments.tsx` and `admin.functions.ts` — this fixes the divergent grade bands.
- Introduce `src/services/<domain>/` modules holding queries and query keys; routes consume hooks only. Migrate `requests.tsx` and `exams.tsx` first, splitting their dialogs into components.
- Standardise pagination on a single helper with consistent page sizes, replacing scattered magic limits.

### Stage 5 — External integration layer (only after Stage 1-2)
- `service_tokens` table (hashed token, scopes, rate limit, tenant), conversations/messages owned by tenant.
- Versioned routes under `src/routes/api/public/v1/*` with token auth verified inside each handler, per-token rate limiting, and tenant-scoped retrieval.
- Publish an OpenAPI document plus an integration README. **Architectural shift** — flag for approval before scheduling.

### Verification approach
There are currently **no tests in this repo** — coverage is zero, which is itself a finding. Each stage adds: Playwright smoke passes over the affected routes, plus targeted checks (a student session attempting cross-user media reads, a rate-limit loop, an upload with a forced DB failure to prove cleanup). I'll keep a running change log as I implement, and stop to ask before anything destructive (bucket migrations, policy replacements that could lock out existing users).

I recommend approving Stages 1-3 for implementation now and treating Stages 4-5 as separate follow-ups.
