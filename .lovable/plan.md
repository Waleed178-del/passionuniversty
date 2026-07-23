# Phase 1 Performance & Scalability Hardening

No new features. Optimize the existing Phase 1 foundation so it holds up at 10k daily visitors and 500–1000 concurrent authenticated users, without touching RLS posture.

## 1. Database indexes (single migration)

Create B-tree indexes covering RLS lookups, joins, and hot filters:

- `user_roles(user_id)`, `user_roles(user_id, role)`
- `students(user_id)`, `students(student_number)`
- `enrollments(student_id)`, `enrollments(course_id)`, `enrollments(term_id)`, `enrollments(student_id, term_id)`
- `course_instructors(course_id, term_id)`, `course_instructors(teacher_id)`
- `course_content(course_id)`, `assignments(course_id)`
- `assignment_submissions(assignment_id, student_id)`
- `exam_attempts(student_id, exam_id)`, `exam_results(attempt_id)`
- `requests(requester_id)`, `requests(status)`, `requests(current_stage)`
- `request_history(request_id)`
- `notifications(user_id, read_at)`, plus `notifications(user_id, created_at DESC)` for cursor paging
- `audit_log(actor_id)`, `audit_log(timestamp DESC)`
- `conversation_participants(user_id)`, `messages(conversation_id, created_at)` (hot for messaging RLS)
- `profiles(email)` (used by notifications compose + messaging lookup)

Print the full `pg_indexes` list for `public` after apply.

## 2. Make `has_role()` cheap

Recreate `public.has_role(uuid, app_role)` as `STABLE PARALLEL SAFE SECURITY DEFINER` (currently STABLE but not marked parallel safe). Confirm `user_roles(user_id, role)` index exists so the lookup is an index-only scan. Capture `EXPLAIN (ANALYZE, BUFFERS)` for a representative policy-protected SELECT (e.g. `SELECT * FROM courses` as an authenticated user) and paste output proving no seq scan on `user_roles`.

## 3. Kill N+1 queries

Audit every `.functions.ts` and route file for:
- queries inside `.map`/loops → replace with a single `select` using nested resource syntax (`select("*, profiles(full_name_ar), programs(name_ar)")`)
- unbounded `select('*')` → replace with explicit column lists
- client-side filtering of full-table fetches → push filters into `.eq/.in/.gte`
- missing `.limit()`/`.range()`

Known hotspots to fix: notifications compose (fetches all profiles), teachers page (roles + profiles), students directory, requests queue, messaging conversation list, admissions queue, analytics aggregations.

## 4. Pagination everywhere

Add server-side pagination to every list surface. Default page size 25, hard cap 100. Reusable `usePagedQuery` hook.

- Offset paging: students, courses, requests queue, submissions
- Cursor paging (created_at + id): audit_log, notifications, enrollments, messages

## 5. TanStack Query caching discipline

Central `queryKeys` factory and per-class `staleTime`:
- Reference (faculties, programs, courses, terms): 10 min stale, 30 min gc
- User-specific (my enrollments, my submissions, my requests): 60 s stale
- Volatile (notifications, messages): 15 s stale
- Global: `refetchOnWindowFocus: false` in `QueryClient` defaults; opt-in per query only where needed

Structured invalidation: after `insert notification` invalidate `["notifications", userId]`, not all.

## 6. Roles/permissions caching

`AuthContext` already loads roles via `useQuery`. Harden it:
- `staleTime: Infinity`, `gcTime: Infinity`
- Invalidate only on `onAuthStateChange` (SIGNED_IN / SIGNED_OUT / USER_UPDATED)
- Route guards read `useAuth().roles` from context — no additional queries
- Prefetch profile row alongside roles at the auth boundary

## 7. Payload and asset weight

- Route-level code splitting is already on (TanStack auto-split); verify no route re-exports components.
- Lazy-load Recharts in `/analytics` and `/reports` via `React.lazy` behind `<Suspense>`.
- Lazy-load `TakeExamDialog`, `ContentDialog`, big dialogs.
- Images: give hero/school images explicit `width`/`height` and `loading="lazy"` (except LCP hero which stays eager with `fetchpriority="high"`); add `<link rel="preload" as="image">` in the index route `head()` for the LCP image.
- Fonts: add `<link rel="preconnect">` for Google Fonts in `__root.tsx` `head()`, load Cairo + Roboto with `display=swap` and Latin/Arabic subsets only. Do not `@import` remote fonts from `styles.css`.
- Run `vite build` and report per-route chunk sizes.

## 8. SSR and cache headers on public pages

Public routes: `/`, `/about`, `/programs-info`, `/admissions-info`, `/accreditations`, `/faqs`, `/news`, `/contact`.

- Ensure they stay SSR (default) and do not import any authenticated hook chain that would pull user session code.
- In `src/server.ts` wrap public GET responses with `Cache-Control: public, s-maxage=300, stale-while-revalidate=3600` and `Vary: Accept-Language`.
- `/news` currently reads `cms_pages` at request time — either move to a server-fn with same cache headers or accept the read; either way the response is cached at the edge and anonymous traffic no longer hits Postgres per request.

## 9. Connection and query safety

- Confirm `supabaseAdmin` and the browser client are already lazy singletons (they are — Proxy pattern). Document the rule and forbid `createClient` calls in `.functions.ts`.
- Add per-role statement timeout via migration: `ALTER ROLE authenticated SET statement_timeout = '5s'; ALTER ROLE anon SET statement_timeout = '3s';` (service_role left uncapped for maintenance).
- Server functions stay stateless (no module-scope mutable state); add a lint note in `AGENTS.md`.

## 10. Realtime discipline

Messaging is the only realtime consumer. Verify each subscription filters by `conversation_id = eq.<id>` and unsubscribes on unmount. Notifications currently poll via TanStack Query — keep it that way; no realtime channel there.

## 11. Verification deliverables

At the end I will print:
1. Full `pg_indexes` list for `public`.
2. `EXPLAIN (ANALYZE, BUFFERS)` for: (a) student loading own courses via enrollments, (b) staff loading paginated requests, (c) any policy-protected read showing `user_roles` index usage.
3. Grep report of any remaining query without `.limit`/`.range` or inside a loop (target: empty).
4. `vite build` per-route bundle sizes.
5. Hosting-plan-bound items I can't fix in code (PgBouncer pool size, edge cache TTLs at the CDN layer, DB compute tier, realtime concurrency ceiling).

## Constraints honored

- No RLS disabled anywhere.
- No role data moved to JWT claims — `user_roles` remains source of truth.
- No security policy weakened; only indexes, function volatility, query shape, caching, and bundling change.

## Technical section

Migrations (2):
1. `perf_indexes_and_has_role` — all `CREATE INDEX IF NOT EXISTS`, `CREATE OR REPLACE FUNCTION has_role ... STABLE PARALLEL SAFE`, `ALTER ROLE ... SET statement_timeout`.
2. None expected for RLS; existing policies already call `has_role`.

Code changes (frontend only, no feature additions):
- `src/router.tsx` — QueryClient defaults (`refetchOnWindowFocus:false`, `staleTime` presets).
- `src/lib/queryKeys.ts` — new key factory.
- `src/lib/pagination.ts` — new `usePagedQuery` helper.
- `src/contexts/AuthContext.tsx` — roles query staleTime Infinity, invalidate on auth event only.
- Every `_authenticated/*.tsx` list route — column projections, `.range()`, nested selects for N+1s.
- `src/routes/_authenticated/analytics.tsx`, `reports.tsx` — lazy Recharts.
- `src/routes/__root.tsx` — font preconnect, LCP preload on index leaf `head()`.
- `src/server.ts` — public route cache headers.

Order of execution:
1. Migration (indexes + has_role + statement_timeout).
2. Query client + auth caching.
3. Query rewrites + pagination.
4. Bundle/lazy/font.
5. Public cache headers.
6. Verification report.
