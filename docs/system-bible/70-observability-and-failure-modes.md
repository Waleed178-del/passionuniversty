# 70 — Observability, Single Points of Failure, Failure Modes

## 1. What telemetry actually exists

| Signal | Where | Retention / access |
| --- | --- | --- |
| Worker logs (`console.error` from `fail()`, `errorMiddleware`) | platform server-function logs | short-lived, no search/alerting |
| Client error capture | `src/lib/error-capture.ts`, `src/lib/lovable-error-reporting.ts` | surfaces runtime errors from the browser |
| Rendered error pages | `src/lib/error-page.ts`, `RouteError`/`RouteNotFound` | user-facing, no telemetry |
| Business audit trail | `public.audit_log` (actor, action, entity, entity_id, metadata) | durable, queryable — the strongest signal in the system |
| Security events | `audit_log` actions: `session.revoked`, `session.step_up_required`, `session.step_up_verified`, `ai.injection_blocked`, `payment_attempts.settled` | durable |
| Abuse counters | `rate_limit_events` (bucket, subject, weight) | durable, rolling window |
| Email delivery | `email_outbox` (status queued/sent/failed/skipped) | durable |
| Async jobs | `print_jobs` (pending/processing/done/failed) | durable |
| Webhook receipts | `payment_webhook_events` (frozen pipeline) | durable |
| DB health / slow queries / linter | platform tooling | on demand |
| Tests | Vitest (202 unit tests), Playwright e2e, CI in `.github/workflows/ci.yml` | per commit |

**There is no APM.** No Datadog, New Relic, Sentry, OpenTelemetry tracing, RUM,
uptime monitor, or alerting rule exists in this repository. Anything the brief
assumes about tracing must be treated as a proposal, not an audit.

## 2. What is missing, ranked

1. **Alerting.** Nothing notifies a human. A broken RLS grant silently empties 17
   pages (this exact class of incident has already happened here) and is only
   found by a user complaining.
2. ~~**Correlation ids.**~~ Closed — see §7. Every server-fn call mints an id and
   every `audit_log` row now carries one, including rows written by triggers.

3. **Structured logs.** `console.error` with free-form prefixes is not queryable.
4. **Uptime/SLO monitoring** for the app and the RAG upstream.
5. **Metrics**: no counters for RPC latency, error rate by `ErrorCode`, exam
   submissions, enrollment volume, or RAG time-to-first-token.
6. **Audit completeness checks**: no reconciliation that every `enrollments` row
   has a matching audit entry.

### Minimum viable proposal (to take to the EM)

- Attach a request id in `errorMiddleware`, log one JSON line per failed server fn
  with `{ requestId, route, code, userId? }` (never PII, never token material).
- Emit counters for `ErrorCode` frequency and for the four security audit actions;
  alert on any `session.revoked` and on `ai.injection_blocked` spikes.
- Synthetic checks: public home page, `/auth`, one authenticated smoke path, and
  `GET /api/rag/conversations` (expects 401 unauthenticated, 200 with a session).
- A daily query for `email_outbox` failures, stuck `print_jobs` in `processing`,
  and enrollments without audit rows.

## 3. Single points of failure

| Component | Blast radius if down | Mitigation today |
| --- | --- | --- |
| Postgres / Data API | total outage (auth checks, every read/write) | none in app; platform HA |
| Managed Auth | nobody can sign in; existing sessions degrade as tokens expire | none |
| Cloudflare Worker deployment | total outage | platform |
| Storage | files, submissions, ID cards, documents unavailable | none |
| Python RAG service | assistant only; 502/503 handled gracefully; rest of app unaffected | **good isolation — copy this pattern** |
| `rate_limit_events` table | if it errors, throttled actions (sign-in, uploads, AI) may be blocked | verify fail-open vs fail-closed behaviour |
| `private.*` helper grants | wide silent read failures across many pages | security linter + tests |

The RAG isolation is the model to follow: an external dependency that fails into a
clearly-labelled degraded state without touching unrelated pipelines.

## 4. Partial-failure catalogue (the "what if it fails halfway" list)

| Scenario | Current behaviour | Severity | Fix direction |
| --- | --- | --- | --- |
| Enrollment inserted, audit write fails | enrollment persists, no audit row | high (compliance) | move insert + audit into one SQL function/transaction |
| Enrollment attempted into a full section | succeeds; capacity ignored | high | lock offering, count, compare (chapter 30 §5) |
| Exam submitted, grading write partially fails | attempt may show submitted without scores | high | idempotent re-grade path; verify `submitExamAttempt` |
| Upload succeeds, DB row write fails | orphaned storage object | medium | periodic orphan sweep, or write row first |
| Storage object deleted, DB reference remains | broken link in UI | medium | resolve-with-fallback + integrity job |
| RAG stream aborted mid-answer | partial text kept, Regenerate offered | low (handled) | – |
| Injection blocked but audit insert fails | still blocked, logged to console | low (handled) | – |
| `decide_profile_change` fails after profile update | not possible — single SQL function, one transaction | low | – |
| Print job crashes while `processing` | row stays `processing` forever | medium | timeout/requeue sweep |
| Email send fails | `email_outbox.status = failed`, nobody notified | medium | alert on failures |
| Token expires mid-flow | RPC returns `unauthorized`, layout bounces to `/auth`, in-progress form data lost | medium | preserve draft state before redirect |

## 5. Performance watch list

- `studentStanding` reads up to 1000 enrollment rows per eligibility check, and
  eligibility is evaluated per enroll action and per degree audit.
- `buildCourseOverview` issues ~10 queries per course page (already batched; do
  not un-batch it).
- Analytics/reports pages fan out across courses and terms — measure before
  extending.
- `unmet_prerequisites()` is PL/pgSQL with nested loops per group/item; cost grows
  with prerequisite complexity.
- Rate limiting counts rows in `rate_limit_events` on every throttled action —
  confirm the index on `(bucket, subject, created_at)` and plan pruning.

## 6. Week 3 deliverable

Produce a one-page failure catalogue for your own three highest-risk paths
(login, enroll, exam submit) using the table format above, plus a prioritised
telemetry proposal with an estimate. That page is the artefact reviewed at the end
of Week 3.

## Refused vs empty (plan §2.6)

The worst failure mode this system had was a refused read rendering as "no
records": the user concludes the data does not exist, and support has nothing to
look up. It is now closed on both sides.

**Server.** Every `.functions.ts` handler refuses through `deny(code, context)`
(`src/lib/deny.ts`), which throws the stable code with the caller's correlation
id attached (`forbidden|<cid>`). `src/lib/deny.test.ts` scans all sources and
fails the build on a bare `throw new Error(ErrorCode.FORBIDDEN)`. Three files
are exempt and listed in that test: refusals raised below the server-function
boundary (`gdpr.ts` precondition, `mpa.server.ts` approval guard,
`session-binding.server.ts` step-up), each re-thrown or handled elsewhere.

**Client.** `isDenial(error)` in `src/lib/server-errors.ts` distinguishes a
refusal from an empty result or a transport failure, and the query client sets
`throwOnError: isDenial` (`src/router.tsx`). A denial therefore escalates to the
route error boundary — every authenticated route sets `errorComponent:
RouteError` — which names the refusal and prints the reference id the user can
quote. Ordinary failures keep their local error/empty handling, and an empty
list still renders as empty.

`RouteError` reads the id from the error itself (`parseServerError`) and falls
back to `lastCorrelationId()` only when the failure carried none.
