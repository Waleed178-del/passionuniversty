# Security Hardening — Four Upgrades

Four sequential upgrades. Each one is finished and type-checked before the next begins.

## Step 1 — Session anomaly detection (device/network binding)

The generated auth middleware (`src/integrations/supabase/auth-middleware.ts`) is auto-managed and must not be edited, so binding is added as a composable middleware that layers on top of it.

- New table `public.session_fingerprints`: one row per access-token session (hashed token id, user id, hashed user-agent, IP prefix, first seen, last seen, revoked flag). Service-role writes only, owner read, RLS enabled, GRANTs included. No change to `user_roles` or the RLS doctrine.
- New `src/lib/session-binding.server.ts` computes the fingerprint from `cf-connecting-ip` (falling back to the first `x-forwarded-for` entry) and `user-agent`, using Web Crypto (`crypto.subtle`) — no Node `crypto` import.
- New `requireBoundSession` middleware in `src/lib/session-binding.functions.ts` that depends on `requireSupabaseAuth`: first request for a session records the fingerprint; later requests compare.
  - User-agent must match exactly.
  - IP must stay inside the original /24 (IPv4) or /48 (IPv6) block, per your choice — normal carrier roaming is tolerated.
  - On drift: mark the row revoked, write an `audit_log` entry (`session.anomaly`), and `fail(ErrorCode.UNAUTHORIZED)`.
- Protected server functions that perform privileged or financial work adopt `requireBoundSession` in place of the bare auth middleware; read-only student functions keep the current middleware so a network hop cannot lock a student out of coursework mid-exam.
- Unit tests for the fingerprint/drift comparison logic (pure functions, no database).

## Step 2 — RAG pre-flight prompt-injection filter

- New `src/lib/rag.schemas.ts`: Zod schema for chat input (trimmed message, 1–4000 chars, locale enum, optional conversation id as UUID) plus a shared `detectInjection()` heuristic.
- Heuristics cover the common vectors: "ignore (all) previous/above instructions", "system prompt", "you are now", "developer mode", "bypass", "disregard your rules", role-tag spoofing (`<|system|>`, `### system`), and long base64/hex blobs. Case- and whitespace-insensitive, Arabic equivalents included.
- Validation and detection run server-side in the RAG proxy from Step 4 (so it cannot be skipped) and are also called client-side in `src/services/ragApi.ts` for instant feedback.
- On detection: write an `audit_log` row (`ai.injection_blocked`) with the actor id and a truncated excerpt, then `fail(ErrorCode.INVALID_INPUT)`. Raw text is never echoed back to the client.
- Unit tests: a corpus of injection strings that must be rejected and benign academic questions (Arabic and English) that must pass.

## Step 3 — Multi-party authorization core

- Migration creating `public.approval_requests` (action key, `mutation_payload` jsonb, `initiator_id`, `approver_id`, `status`, reason, decided_at, expiry) with RLS enabled, GRANTs, and an FSM trigger in the same style as the existing `assert_request_transition()` — legal moves only: `pending -> approved | rejected | expired | cancelled`.
- `src/lib/mpa.schemas.ts`, `src/lib/mpa.server.ts`, `src/lib/mpa.functions.ts`:
  - `requestHighPrivilegeAction` inserts a pending request for the signed-in initiator.
  - `approveAction` requires the approver to hold `super_admin` and to be a different user id than the initiator; self-approval is rejected in the database (a `CHECK`-backed guard in the decision function) as well as in the server function, so it cannot be bypassed.
  - Rejection/expiry paths and full audit trail on every decision.
- First consumers wired: bulk role grants, grade release, and invoice cancellation now create an approval request instead of mutating directly, and execute the stored payload only after approval.
- Staff UI: a pending-approvals panel in `/administration` for initiating, reviewing, approving, and rejecting.
- Unit tests for the FSM transition table and the self-approval / role guards.

## Step 4 — Strict network trust for the RAG service

Today the browser calls the Python service directly, so a Worker-only header would be trivially absent. Per your choice, all RAG traffic moves behind our Worker.

- New server routes under `src/routes/api/rag/` proxying chat (SSE passthrough), conversations, and knowledge-base document endpoints. Each route authenticates the caller (Supabase JWT), applies the Step 2 validation, applies the existing `aiAsk` rate limit, and only then calls the Python service.
- The proxy attaches `X-Platform-Service-Token: process.env['RAG_SERVICE_TOKEN']` (read inside the handler) plus the caller's verified JWT. The token is never sent to the browser.
- `src/services/ragApi.ts` keeps its exact public client contract but points at the same-origin proxy paths; mock mode stays intact.
- `docs/rag-api-contract.md` updated: the Python service MUST validate both the Supabase JWT and the static `X-Platform-Service-Token`, rejecting any request missing either with `401`. Notes on token rotation and on why direct browser access is no longer supported.
- A `RAG_SERVICE_TOKEN` secret must be saved for the proxy to work; the plan includes requesting it and keeping the proxy fail-closed (`ErrorCode.UPSTREAM_FAILED`) until it exists.

## Technical notes

- All new server logic follows the existing split: `*.schemas.ts` (client-safe Zod), `*.server.ts` (server-only helpers), `*.functions.ts` (thin `createServerFn` wrappers with no sibling runtime helpers).
- Only Web-standard APIs are used (`crypto.subtle`, `fetch`, `Headers`, `TextEncoder`) — no Node native modules.
- Every failure path throws a mapped `ErrorCode` via `fail()`; raw upstream and Postgres text stays in server logs.
- After each step: `bunx tsc --noEmit`, ESLint, and the test suite (currently 136 tests) must pass before starting the next step.
