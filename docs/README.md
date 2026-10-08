# Passion University Platform — Technical Documentation

Authoritative engineering documentation for the web platform (SIS + LMS + Exams +
Requests + Finance + CMS + AI assistant). The mobile application is explicitly
out of scope.

## How to read this

| Document | Answers |
| --- | --- |
| [01 — Architecture](./01-architecture.md) | Runtime topology, execution model, boundaries, request lifecycles |
| [02 — Data model](./02-data-model.md) | Every domain's tables, enums, invariants, derived values, triggers |
| [03 — Security model](./03-security-model.md) | AuthN, MFA, RBAC, RLS doctrine, storage, headers, input validation |
| [04 — Domain modules](./04-domain-modules.md) | Per-module behaviour: rules, state machines, edge cases, routes |
| [05 — API contracts](./05-api-contracts.md) | Server functions and HTTP routes: inputs, outputs, error codes |
| [06 — Frontend, i18n & RTL](./06-frontend-i18n-rtl.md) | Routing, data fetching, design system, bilingual/RTL rules |
| [07 — Operations](./07-operations.md) | Environments, secrets, tests, CI, deploy, runbooks, observability |
| [08 — ShamCash online payments](./08-payments-shamcash.md) | How ShamCash online payments work and their security guarantees |
| [Phase 3 contracts](./phase3-domain-contracts.md) | Original schema/API design record for fees, attendance, curriculum, rooms |
| [System Bible 50 — RAG assistant](./system-bible/50-rag-chatbot.md) | In-project assistant: ingestion, pgvector retrieval, streaming, safety filters |

**New engineers start here:** [System Bible](./system-bible/README.md) — a
code-referenced onboarding pack covering the auth, enrollment, content/learning
and RAG pipelines, plus runbooks and a 4-week study plan. Payments are excluded
(Under Development).

Cross-cutting conventions live in [`AGENTS.md`](../AGENTS.md); the delivery
backlog lives in [`ROADMAP.md`](../ROADMAP.md).


## The ten rules that explain most of the codebase

1. **The database is the last line of defence.** Every table has RLS enabled and
   explicit `GRANT`s. UI checks are convenience; policies and triggers are truth.
2. **Roles live in `user_roles`, never on `profiles`.** Policy checks go through
   `SECURITY DEFINER` helpers (`private.has_role`, `is_registry_officer`,
   `is_support_agent`) to avoid recursive RLS.
3. **Money and grades are derived, never posted from the browser.** Invoice
   totals recompute from lines by trigger; GPA and weighted grades come from
   `src/lib/grading.ts`.
4. **Server logic is split three ways:** `*.schemas.ts` (Zod, isomorphic),
   `*.server.ts` (server-only logic), `*.functions.ts` (thin `createServerFn`
   wrappers). Route files import only `*.functions.ts`.
5. **`*.functions.ts` module scope stays empty of runtime code.** Imports,
   types, and exported server functions only; heavy imports happen inside
   handlers via `await import(...)`.
6. **Errors are codes, not messages.** `src/lib/server-errors.ts` maps every
   failure to a stable code; the UI translates it. Provider and Postgres text
   never reaches the browser.
7. **Every mutation that matters is audited** through
   `src/lib/audited-mutation.ts` into `audit_log`.
8. **State machines are enforced in SQL.** Request transitions are validated by
   `assert_request_transition()` against the `request_transitions` table.
9. **Bilingual and bidirectional by construction.** Content carries `_ar`/`_en`
   pairs; layout uses logical properties only, enforced by ESLint.
10. **Frozen ≠ deleted.** Retired surfaces are gated by
    `src/lib/feature-flags.ts` so the code stays type-checked and tested.

## Fast orientation

```text
src/
  routes/                 file-based routing (public + _authenticated + api/public)
  lib/                    domain logic, schemas, server functions, pure engines
  components/             feature components + shadcn primitives in components/ui
  contexts/               AuthContext, I18nProvider
  hooks/                  pagination, realtime refresh, proctoring, direction
  i18n/                   en.json, ar.json, config.ts
  services/               external RAG client (SSE)
  integrations/supabase/  generated clients, auth middleware (do not edit)
e2e/                      Playwright specs
docs/                     this documentation set
```

Verification commands: `bun run test` (136 unit tests), `bunx tsgo --noEmit`,
`bun run lint`, `bun run test:e2e`.
