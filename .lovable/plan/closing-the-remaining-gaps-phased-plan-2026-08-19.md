# Closing the Remaining Gaps — Phased Plan

Ten open items, grouped into six phases ordered by value and risk. Each phase is independently shippable; ShamCash is last as requested.

---

## Phase 1 — In-house AI Assistant + RAG (replaces the external Python service)

Goal: the assistant answers from our own knowledge base, with no external service and no mock mode.

- Enable `pgvector` (available, not yet installed) and add a `kb_documents` / `kb_chunks` pair: document metadata (title, tags, source, uploader, status) plus chunk rows holding text and an embedding vector, with an index for similarity search and staff-only access rules.
- Ingestion as a server function: accept pasted text or an uploaded file from the existing media bucket, chunk it (~800 tokens, overlap), embed each chunk through the Lovable AI gateway, and move the document through queued → processing → indexed → failed with a stored failure reason.
- Retrieval + answer server route: embed the question, take top-k chunks above a similarity floor, and stream the answer over SSE with citations. Below the floor, return an explicit "not in the knowledge base" refusal instead of a guess — this is the retrieval-threshold/fallback policy that was previously undocumented and externally owned.
- Keep the existing safety layer as-is: prompt-injection pre-filter, `audit_log` block rows, `ai_usage` accounting, and the `ai.ask` rate rule.
- Rewire `src/services/ragApi.ts` to the new in-project endpoints, delete mock-mode branching and the `VITE_RAG_API_URL` / `RAG_SERVICE_*` variables, and keep `/assistant`, `/assistant/$conversationId` and `/knowledge-base` UIs unchanged apart from the removed "mock" state.
- Persist conversations locally (conversation + message tables scoped to the owner) so history and the reload-restores-thread behaviour become ours.
- Rewrite `docs/system-bible/50-rag-chatbot.md` and retire `docs/rag-api-contract.md`.

## Phase 2 — Learning progress + media delivery

- Per-lesson progress table keyed by student and content item: state (not started / in progress / completed), last position for video, timestamps; students write only their own rows, instructors read aggregates for their courses.
- `/learning` gains per-item completion controls, a course progress bar, and a resume marker; the course card shows "x of y complete".
- Instructor view: completion percentage per enrolled student for the selected course.
- Video delivery: serve course video through signed, short-lived storage URLs with range requests so seeking works, rather than a plain public link.

## Phase 3 — Bulk import and roster/grade export — DONE

> Implemented: `/bulk` staff console (`src/routes/_authenticated/bulk.tsx`), pure CSV/Zod layer (`src/lib/bulk.ts`), staff-only commit/export logic (`src/lib/bulk.server.ts`, thin wrappers in `src/lib/bulk.functions.ts`), templates with BOM, per-row error preview, per-row commit results, roster + gradebook CSV exports scoped to staff or the assigned instructor, everything audited in `fee_export_log` (action/scope CHECK widened). Student imports create Auth accounts with rollback on failure; enrollment imports reuse `enrollStudent` so capacity/prerequisite/billing triggers fire.

- CSV/Excel import for students, courses and enrollments: upload → parse → validate row-by-row against the existing Zod schemas → preview table with per-row errors → commit only valid rows, with a summary written to the audit log. Imports reuse existing insert paths so capacity, prerequisite and billing triggers still fire.
- Downloadable template per entity so column names are unambiguous (Arabic-safe UTF-8 BOM, same helper as the fees CSV).
- Exports: course roster and gradebook to CSV and PDF, reusing the fees export logging so every export is traceable.

## Phase 4 — Public site completeness — DONE

> Implemented: `admissions-info`, `programs-info`, `contact` and the home page now use the `about`-style CMS-with-bundled-fallback pattern (`useCmsPage` on slugs `admissions` / `programs` / `contact` / `home`; hero copy overridable, `CmsBlocks` injected, optional CMS body prose; interactive directories and the apply CTA stay bundled). Breadcrumbs: new `AppBreadcrumbs` component (`src/components/common/AppBreadcrumbs.tsx`) on course detail, student detail, requests (student + staff views and the details dialog) and fees; the breadcrumb primitive's separator chevron now mirrors in RTL.

- Move `admissions-info`, `programs-info`, `contact` and the home page onto the same CMS-with-bundled-fallback pattern the `about` page already uses, so editors can change copy without a deploy and nothing goes blank when unauthored.
- Breadcrumbs: add a trail driven by the route hierarchy to authenticated detail routes (course, student, request, invoice) using the existing breadcrumb primitive and i18n keys, RTL-correct.

## Phase 5 — Requests SLA + operations and quality — DONE

> Done so far:
> - SLA escalation (default policy: per-stage SLA days already data-driven, 48h "due soon" window, calendar days, notify-only escalation to supervisors — see Open question to change): `requests.escalated_at` + index (migration), pure `src/lib/sla.ts` state/filters, `escalateOverdue` in `src/lib/requests-workflow.server.ts` (one-shot stamp, supervisor notifications, audit rows) exposed as `escalateOverdueRequests`, staff queue SLA filter, "due soon"/"overdue"/"escalated" badges, and the "Escalate overdue" action in `/requests`.
> - Correlation IDs: `src/lib/correlation.ts` middleware (client mints `x-correlation-id`, server logs failures under it, handlers read it via `correlationIdOf`), registered first in `src/start.ts` `functionMiddleware`; audit rows in the request workflow now carry `correlation_id`; `RouteError` and the SSR error page surface a reference id.
> - Enrollment atomicity: `enroll_student_atomic` security-definer routine (service-role only) commits the enrollment row and its audit entry in one transaction; `enrollStudent` in `src/lib/curriculum.server.ts` now calls the RPC after staff/eligibility checks.
> - Database-level authorization tests: `src/lib/db-authz.live.test.ts` connects over PostgREST as `anon` and as a seeded student and asserts real Postgres behaviour (anon blind to students/profiles, no self-role-grant, identity-field trigger revert, registry unreachable). Gated on `RUN_DB_AUTHZ=1` + seeded credentials; skipped in the default run.
> - GDPR: `src/lib/gdpr.ts` / `gdpr.server.ts` / `gdpr.functions.ts` — `exportMyData` (own-record bundle across `EXPORT_SECTIONS`, read under RLS, rate-limited, audited), `requestAccountErasure` (staff-approved workflow request, one pending per user), `executeErasureRequest` (identity anonymisation, registry/session/MFA/notification/AI-data deletion, user storage-object removal, academic and financial records retained). Settings → Privacy & data UI; retention schedule documented in `docs/system-bible/80-privacy-gdpr.md`.

## Phase 6 — ShamCash unfreeze (last)

Flip `onlinePayments` to true, run a sandbox end-to-end checkout, verify webhook signature and idempotency against the real gateway, and reconcile a live test payment. Blocked until merchant credentials and the gateway contract exist.

Not planned: onboarding tour and offline/service worker — parked as lowest priority.

---

## Technical notes

- Embeddings and generation both go through the Lovable AI gateway; no third-party key needed.
- RAG retrieval runs as a server route (streaming `Response`), ingestion as `createServerFn`; all knowledge-base access stays behind the existing role gate.
- New tables follow the project convention: grants, RLS enabled, policies, `created_at`/`updated_at` with the update trigger.
- Import/export parsing runs client-side where possible; commits go through server functions so triggers and audit logging apply.

## Open question

Requests SLA needs a policy from you: which request types get which response and resolution targets, whether business days or calendar hours count, and what escalation should do (notify supervisor only, or also reassign).
