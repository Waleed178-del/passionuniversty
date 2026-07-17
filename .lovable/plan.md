
# Phase 1 — Foundation for PIU Syria & Gulf Platform

Web-only. TanStack Start + Lovable Cloud. Arabic (RTL) default, English toggle. Branded per the provided visual identity. Later phases (SIS logic, LMS, Exams, Requests, CMS content, AI, Reports) will follow in separate iterations — this phase makes them safe to build.

## What ships in Phase 1

**1. Backend enabled**
- Enable Lovable Cloud (managed Supabase: Postgres + Auth + Storage + server functions).
- Provision `LOVABLE_API_KEY` for the future AI bridge (used later).

**2. Complete database schema (from spec Section 3)**
All tables the platform depends on, so later phases only add columns/logic — never re-architect:
- Identity: `profiles` (1:1 with `auth.users`), `user_roles` (separate table, `app_role` enum: `student | teacher | staff | trainer | company | super_admin`), `roles_permissions` (role/resource/action matrix).
- SIS: `admissions`, `academic_terms`, `faculties`, `programs`, `courses`, `students`, `enrollments`, `course_instructors`, `transcripts`.
- LMS: `course_content`, `assignments`, `assignment_submissions`, plus `content_visibility` view.
- Exams: `question_bank`, `exams`, `exam_questions`, `exam_attempts`, `exam_results`.
- Requests: `requests`, `request_history`.
- Comms/CMS: `notifications`, `email_templates`, `cms_pages`, `knowledge_base`.
- `audit_log` (append-only; no UPDATE/DELETE grants to anyone).
- All enums (admission status, request type/status, content type, question type, etc.).
- `has_role(user_id, role)` SECURITY DEFINER function for RLS.
- RLS on every table + explicit `GRANT` per public-schema table.
- Auto-create `profiles` + default `student` role via trigger on new `auth.users`.

**3. Authentication**
- Supabase Auth: email/password (spec calls out MFA later for exams — Phase 5).
- Managed `/auth` public route; managed `_authenticated` gate.
- Root `onAuthStateChange` listener for cache/router invalidation.
- Sign-out hygiene (cancel queries, clear cache, replace-navigate to `/auth`).

**4. Bilingual + branded shell**
- i18n framework (`i18next` + `react-i18next`) with `ar` (default) and `en` bundles.
- `dir="rtl"` / `dir="ltr"` on `<html>` driven by current locale; language toggle in header persists to `localStorage`.
- Design tokens from the visual-identity PDF wired into `src/styles.css` (all semantic tokens, both light/dark):
  - Deep Royal Blue `#003366` → primary
  - Bright Academic Red `#CC0000` → destructive/accent
  - Light Gray `#CCCCCC`, Dark Gray `#444444` → muted/border
  - Chart palette: `#003399 #0066CC #3399FF #FF6600 #FF3333 #CC0000`
- Typography: Cairo (Arabic headings/body) + Roboto (Latin) via `<link>` in `__root.tsx`.
- App logo/wordmark placeholder derived from PDF (real SVG later).
- Head metadata: real title/description in Arabic + English on public routes.

**5. Layout & routing (empty shells)**
- Public: `/` (landing/CMS placeholder), `/auth`, `/about` (CMS-driven later).
- Authenticated shell with shadcn Sidebar; sidebar menu is role-filtered.
- Role-based dashboard router: `/dashboard` redirects to per-role home
  (`/student`, `/teacher`, `/staff`, `/trainer`, `/company`, `/admin`).
- Empty route shells (each renders a titled "Coming in Phase N" empty state) for every top-level module: Admissions, Students, Teachers, Courses, Programs, Faculties, Learning, Assignments, Exams, Requests, Documents, Notifications, Messaging, AI Assistant, CMS, Reports, Analytics, Administration, Settings.
- Global error + notFound boundaries; loading skeletons on the shell.

**6. Super-admin seed path**
- Migration inserts a `super_admin` role row for the first user that signs up with a designated email (env-driven), so you can log in and see admin nav immediately.

## What is explicitly NOT in Phase 1

Not built yet — routes exist but show empty states. Each becomes its own build turn:
- Admissions workflow, transcripts, enrollment logic (Phase 2 — SIS)
- Course content upload, assignments, submissions (Phase 3 — LMS)
- Question bank, exam sessions, MFA-gated attempts, grading (Phase 4)
- Request workflows + approvals + templated email (Phase 5)
- CMS page editor + branding editor + knowledge base (Phase 6)
- AI chatbot + LMS assist server functions (Phase 7)
- Reports/analytics dashboards with real KPIs (Phase 8)
- Native mobile app (explicitly excluded per your instructions)
- YouTube/Facebook/Google Meet integrations (later, server-side only)

## Technical Details

- Stack: TanStack Start (React 19, Vite 7, SSR, file-based routing) + Tailwind v4 + shadcn/ui + Lovable Cloud (Supabase).
- `src/routes/_authenticated/` holds every signed-in surface. Per-role subtrees use pathless `_authenticated/_admin/`, `_authenticated/_staff/`, etc., each gating in `beforeLoad` via `context.auth.hasRole(...)` from a `useUserRoles()` context built off the `user_roles` table (never from JWT claims).
- Roles live ONLY in `public.user_roles` (never on profiles) with `public.has_role()` used inside every RLS policy to avoid recursion.
- `audit_log`: INSERT-only grants; no UPDATE/DELETE to anon/authenticated/service_role via policy design.
- i18n stored as JSON namespaces per module (`common`, `auth`, `sis`, `lms`, ...) so later phases just add keys.
- Design tokens defined as semantic CSS variables — no hardcoded colors in components.
- Server functions live in `src/lib/*.functions.ts`; privileged work uses `requireSupabaseAuth`; admin-only ops load `supabaseAdmin` inside the handler.
- AI Gateway helper (`src/lib/ai-gateway.server.ts`) scaffolded but unused until Phase 7.

## File layout added

```text
src/
  routes/
    __root.tsx                 (branded shell, i18n provider, fonts, RTL)
    index.tsx                  (public landing)
    auth.tsx                   (sign in / sign up)
    _authenticated/
      route.tsx                (managed gate)
      dashboard.tsx            (role redirector)
      _student/…               (student home + module shells)
      _teacher/…
      _staff/…
      _trainer/…
      _company/…
      _admin/…                 (super_admin)
  components/
    layout/ AppSidebar, Header, LanguageToggle, ThemeToggle, RoleBadge
    ui/     (shadcn primitives already present)
    common/ EmptyState, PageHeader, LoadingSkeleton
  contexts/  AuthContext, RolesContext, I18nProvider
  hooks/     useUserRoles, useHasRole, useLocale, useDirection
  lib/       supabase server helpers, ai-gateway.server.ts (scaffold), utils
  i18n/      ar/*.json, en/*.json, config.ts
  styles.css (PIU tokens: primary/accent/chart, RTL utilities)
supabase/migrations/
  0001_enums_and_roles.sql
  0002_identity_profiles.sql
  0003_sis_tables.sql
  0004_lms_tables.sql
  0005_exams_tables.sql
  0006_requests_tables.sql
  0007_cms_notifications_kb.sql
  0008_audit_log.sql
  0009_rls_policies.sql
  0010_triggers_and_seed.sql
```

## Success criteria for Phase 1

- New signup lands on a role-appropriate empty dashboard in Arabic with correct RTL, PIU colors, and fonts.
- Language toggle flips the whole app to English (LTR) and back, persisted.
- Super admin can see every module in the sidebar; a student sees only student-scoped items.
- Every module route renders a branded empty state — no 404s, no broken loaders.
- All tables exist with RLS + grants; direct SQL as `authenticated` cannot read other users' rows.
- Build passes, published deploy works, no console errors.

Ready to build on approval.
