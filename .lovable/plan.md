# System Study & Onboarding Plan ("System Bible")

Goal: a written, code-referenced onboarding pack for new engineers covering Auth, Enrollment, Content/Learning, and the RAG chatbot. Payments stay out of scope (marked "Under Development / Frozen").

Deliverable: a new `docs/system-bible/` folder (Markdown, versioned with the repo), cross-linked from `docs/README.md`. Existing `docs/01-architecture.md` … `docs/08-payments-shamcash-frozen.md` are reference sources, not replacements — the Bible is task-oriented onboarding, and each chapter cites concrete `path:line` anchors so a junior dev can follow along in the editor.

## Reality check (from reading the repo, so the doc doesn't describe a system we don't have)

- Single deployed app, not microservices: TanStack Start (React 19 + Vite) rendering and server functions in one Cloudflare Worker. No Kafka, no Redis, no Datadog/New Relic.
- Backend is Lovable Cloud (Postgres + Auth + Storage). Business logic lives in `createServerFn` handlers in `src/lib/*.functions.ts` / `*.server.ts`; RLS + `SECURITY DEFINER` helpers in the `private` schema are the real authorization layer.
- Only two raw HTTP routes exist: `src/routes/api/rag.$.ts` (RAG proxy) and `src/routes/api/public/payments/shamcash.ts` (frozen).
- The RAG service is an external Python service; the app is a client + same-origin gateway (`src/lib/rag-proxy.server.ts`, `src/services/ragApi.ts`, contract in `docs/rag-api-contract.md`). Embeddings, vector store, and prompt assembly live outside this repo — the Bible documents the contract, the auth/role gate, the injection pre-filter, and the mock mode, and flags what must be answered by the Python team.
- No CDN/HLS video pipeline today: course content is rows in `course_content` plus Storage objects fetched via signed URLs.

Chapters that describe absent infrastructure will say so explicitly, with a "Gap / open question" block instead of invented detail.

## Chapter set

1. `00-orientation.md` — how to run, test, and debug locally; repo map; the 4 execution tiers (browser → server fn → Postgres/RLS → external services).
2. `10-architecture.md` — textual architecture diagram (ASCII), request lifecycle for an SSR page vs. a server-fn RPC, trust boundaries, where secrets live.
3. `20-auth-pipeline.md` — sign-up via `/apply`, sign-in `src/routes/auth.tsx`, session state in `src/contexts/AuthContext.tsx`, bearer attachment (`src/start.ts` + `auth-attacher.ts`), server-side validation (`auth-middleware.ts`), the `_authenticated` gate, MFA/AAL2 step-up, session fingerprint binding (`session-binding*.ts`), role model (`user_roles`, max-two-roles trigger, `private.has_role`), password reset. Includes the authorization matrix (role × surface × table policy).
4. `30-enrollment-pipeline.md` — browse → offering → enroll state flow; prerequisite engine (`public.unmet_prerequisites`, `enforce_prerequisites` trigger); the two insert paths in `curriculum.server.ts` (user-scoped vs. admin) and why; audit writes; capacity/seat handling and concurrency — documented honestly, including whether a real seat-count guard exists.
5. `40-content-learning-pipeline.md` — `course_content`, assignments, exams/attempts, attendance and progress surfaces; Storage signed-URL access; caching via TanStack Query defaults (`src/router.tsx`); quiz/exam submission integrity and resume behavior; network-failure edge cases.
6. `50-rag-chatbot.md` — client (`AssistantChat.tsx`, `ragApi.ts`, mock mode), gateway and role gate (`rag-proxy.server.ts`), injection pre-filter (`rag.server.ts`), knowledge-base ingestion UI (`/knowledge-base`), SSE streaming and sources, conversation history ownership, hallucination fallbacks, and the open questions for the Python side (embedding model, chunking, top-k, reranking, latency budget).
7. `60-payments-frozen.md` — one page: "Under Development", the feature flag, and the dependency edges other pipelines must tolerate. No technical analysis.
8. `70-observability-and-failure-modes.md` — what telemetry actually exists (server-fn logs, error capture, audit_log, security linter) vs. missing; single points of failure; partial-failure catalogue (enrollment failing after audit write, RAG upstream down, Storage 403).
9. `80-privacy-gdpr.md` — personal data inventory (identity fields, national ID registry, documents, progress, chat logs), lawful-basis notes, retention/erasure gaps, and where PII must never be logged.
10. `90-testing-qa.md` — current coverage baseline (Vitest unit suite + Playwright e2e), critical-path gaps for login/enrollment, integration strategy, and a RAG accuracy prompt set (in-KB factual, out-of-KB refusal, Arabic/English parity, injection attempts, citation checks).
11. `95-runbooks.md` — runbook template plus three filled examples: failed enrollment, user locked out / step-up loop, RAG returning empty or erroring.
12. `99-4-week-study-plan.md` — the phased plan below, with per-day reading lists, hands-on exercises, and "questions to ask" checklists.

## 4-week phased plan (content of chapter 12)

- **Week 1 — Data & infrastructure discovery:** map the schema for the three pipelines (tables, enums, triggers, policies); build the endpoint inventory (every server fn + the two API routes, with auth requirements); list external dependencies (Auth, Storage buckets, email outbox, RAG service, frozen payment provider). Exercise: run the app, sign in as each demo role, capture what loads.
- **Week 2 — Core logic & business rules:** trace prerequisite evaluation and enrollment writes line by line; build the authorization matrix and verify three claims against the database with read queries; document FSMs (requests, admissions, approvals).
- **Week 3 — Performance & observability:** query cache/staleness behavior, N+1 and heavy list reads, slow-query review, single points of failure, partial-failure catalogue, and a concrete telemetry proposal for what's missing.
- **Week 4 — RAG & chatbot:** ingestion audit, retrieval accuracy and latency review with the prompt set, injection filter red-teaming, fallback and citation behavior, and the contract questions for the Python team.

Each week ends with a review artifact (schema map, matrix, failure catalogue, RAG scorecard) so progress is checkable.

## Documentation plan (chapter 11/12 tail)

Where to update API surface docs: `docs/05-api-contracts.md` for server functions, `docs/rag-api-contract.md` for the RAG contract, plus a generated endpoint inventory table in `20/30/40` chapters. Note that there is no Swagger/OpenAPI artifact today — the plan proposes either keeping the Markdown inventory as the source of truth or generating OpenAPI for the two HTTP routes only, and calls that out as a decision for the EM rather than silently inventing a spec.

## Technical notes

- Documentation only: no source, schema, or config changes. Read-only database queries may be used to verify policy/trigger claims before writing them.
- Every current-state assertion in the Bible must carry a `path:line` or a query result behind it; anything unverified goes in a "Gap / open question" block.
- Chapters are written in English, ~400–900 lines each for the pipeline chapters, shorter for the frozen and orientation ones. `docs/README.md` gains a link to the new folder.
- Optional follow-up (not included unless asked): a single consolidated PDF export like the earlier deep-dive.
