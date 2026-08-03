# Phase 6 — Polish & Operations

## Step 1 assessment (what I actually found)

- **Pagination: none anywhere.** There is not a single `.range(...)` or `count: 'exact'` list query in the app. Every list is a flat cap: students `.limit(500)`, messaging `.limit(500)`, administration audit log `.limit(500)`, enrollments `.limit(500)`/`.limit(200)`, notifications `.limit(200)`, documents `.limit(100)`, settings `.limit(100)`, and analytics pulls `.limit(5000)` per table client-side.
- **Global search: not built.** `cmdk` is installed and `src/components/ui/command.tsx` exists, but nothing imports it; the app header has no search field and no keyboard shortcut.
- **Form validation: effectively none.** `react-hook-form`, `zod`, and `@hookform/resolvers` are installed, and `src/components/ui/form.tsx` exists, but no app form uses them. Every dialog/form (auth, admissions, courses, programs, faculties, exams, requests, CMS, grading, settings) uses raw `useState` fields with at most HTML `required`. Server functions do validate with Zod (`dashboard.functions.ts`, `exams.functions.ts`, etc.), so the backend is the only real gatekeeper today.
- **Mutations: no optimistic updates.** ~70 `useMutation` calls across 19 routes; all follow await-then-`invalidateQueries`. No `onMutate`/rollback anywhere.
- **E2E: partially there.** `playwright.config.ts` plus `e2e/public.spec.ts` and `e2e/authenticated.spec.ts` exist. The authenticated suite is route-smoke only (visit page, expect no error) and self-skips unless `E2E_SUPABASE_*` or `E2E_EMAIL/PASSWORD` env vars are set. No journey tests, no fixtures, no seed helpers.
- **CI/CD: none.** No `.github/` directory. Deployment is Lovable's own publish pipeline (frontend on Publish, backend immediately) — there is no Vercel/Docker/VPS target to script.
- **Error boundaries & skeletons: already done** in Phase A — `RouteError`/`RouteNotFound` on all routes, `DataState` skeletons on lists.

## What this phase builds

### 1. Global search (Cmd/Ctrl+K)

- New `src/lib/search.server.ts` + `search.functions.ts`: one authenticated server function that fans out role-scoped queries over students/profiles, courses, programs, requests, exams and CMS pages, returning `{ type, id, title, subtitle, url }` results, 5 per group.
- Role scoping enforced server-side: students only match their own record, their courses and their own requests; teachers match their courses and enrolled students; staff/registrar/dean match everything.
- `src/components/search/GlobalSearch.tsx` using the existing `cmdk` Command dialog: debounced query, grouped results with icons, keyboard nav, recent searches in `localStorage`, and role-aware quick actions (New request, My transcript, New course…). Mounted once in the authenticated layout, opened from a header search button and `Cmd/Ctrl+K`.
- Matching is server-side `ilike` on name/code/title columns plus a trigram index migration so `cs301` style partial matches stay fast. No external search service.

### 2. Server-side pagination

- `src/hooks/usePagination.ts` (page/limit state kept in the URL via `validateSearch` where the list owns the route) and `src/components/common/Pagination.tsx` (prev/next, page indicator, total count, page-size select).
- Convert list queries to `.range(from, to)` with `{ count: "exact" }`, returning `{ data, pagination: { page, limit, total, totalPages, hasNext, hasPrev } }`.
- Routes converted: students index, courses index, enrollments, requests queue, documents, notifications, administration audit log, messaging history (load-more instead of pages), CMS pages, teachers.
- Analytics keeps aggregate reads but moves the `.limit(5000)` scans to database-side counts/aggregates so the dashboard is not shipping thousands of rows to the browser.
- Migration adds the missing indexes for the sort/filter columns used by those lists.

### 3. Zod + react-hook-form on data-entry forms

- New `src/schemas/` directory, one file per domain (`auth.ts`, `admissions.ts`, `courses.ts`, `programs.ts`, `requests.ts`, `exams.ts`, `grading.ts`, `cms.ts`, `profile.ts`), exported so the matching server functions import the same schema instead of a duplicate.
- Forms migrated to `useForm` + `zodResolver` with the shadcn `Form`/`FormField` primitives and inline field errors: auth (sign-in, sign-up, reset), profile/settings, admissions application and decisions, course/program/faculty create-edit, exam and question authoring, request submission, grade entry, CMS page editor.
- Bilingual error messages via i18n keys, so validation text follows the AR/EN toggle.

### 4. Optimistic updates

- Standard `onMutate` → snapshot → `setQueryData` → `onError` rollback + toast → `onSettled` invalidate, applied where latency is most visible: grade entry and grade release, request approve/reject stage transitions, attendance marking, notification read/dismiss, request submission (temp id until server responds), and assignment submission.
- Left non-optimistic on purpose: payments/invoice writes, exam submission scoring, admission decisions with side effects — the server stays the source of truth there.

### 5. E2E suite

- `e2e/fixtures.ts` with helpers to inject the Supabase session from env, plus per-role storage-state setup in `e2e/auth.setup.ts` so each spec reuses one sign-in.
- Journey specs: `student.spec.ts` (dashboard → course → grades → submit assignment → request transcript → track status), `instructor.spec.ts` (courses → attendance → grade entry → release), `admin.spec.ts` (search a student → student detail → approve request → dashboard KPIs are non-zero), and the existing public/route smoke suites kept as a regression net.
- Specs self-skip without credentials, so a credential-less environment still runs the public suite. Docs for running locally go in `docs/testing.md`.

### 6. CI

- `.github/workflows/ci.yml`: install → `lint` → typecheck → `vitest run` → `vite build` → Playwright (public suite always, authenticated suite only when repo secrets are present).
- No deploy job: this project ships through Lovable's publish flow, so a deploy stage would be dead config. The workflow is the test/lint gate for the connected GitHub repo, with a short secrets-setup note in `docs/testing.md`.

## Technical notes

- Search and pagination reads go through `createServerFn` with `requireSupabaseAuth` so RLS applies as the caller; no admin client and no new anon exposure.
- One migration in this phase: trigram/`btree` indexes for search and list sort columns. No schema or policy changes.
- Shared schemas live in `src/schemas/` (client-safe, no server imports) so both the form and the server function validate identically.
- Existing `useRealtimeRefresh` invalidation stays; optimistic writes use `onSettled` invalidate so realtime and optimistic paths converge instead of fighting.
