# PIU — Academic Programmes Overhaul: Master Plan

**Baseline:** PIU Master Technical Documentation (2026-08-24) plus the university's Lovable spec. Phase 0 re-verifies the documentation, since it is about three weeks old.

**Standing rules for every phase:**

1. Respect the suffix contract: `*.schemas.ts` is isomorphic, `*.server.ts` is Worker-only, `*.functions.ts` holds thin `createServerFn` wrappers. Never edit `src/integrations/supabase/`.
2. The database is the truth. Every UI rule is also enforced by RLS, a trigger, or a constraint; Zod alone is cosmetic.
3. Components use semantic tokens only and logical properties only (`ms-/me-/ps-/pe-/start-/end-`).
4. `ar.json` and `en.json` are updated together, with domain-namespaced keys.
5. Every new table: `ENABLE ROW LEVEL SECURITY` right after `CREATE TABLE`, with grants that match its policies exactly.
6. Every public route has `head()`, `RouteError`, `RouteNotFound`, and a single `<h1>`.
7. Gates for every phase: `bun run lint`, `bunx tsgo --noEmit`, `bun run test`, `check-workflow-nulls.sh`. Passing tests never drop below the Phase 0 baseline.
8. At each **STOP**, halt and wait for approval.

---

## PART A — Conflicts Between the Spec and the Platform

These come from the documentation; Phase 0 confirms or refutes each with evidence.

### A.1 Routing


| ID  | Conflict                                                                                                                                                                 | Impact                                                                                                    |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| C1  | The spec wants public `/programs/*`, but `/programs` and `/faculties` already exist as authenticated staff routes (§6.2)                                                 | Duplicate paths: the build fails or routes shadow each other                                              |
| C2  | The spec redirects `/degrees/*`, which doesn't exist. The real legacy URLs are `/programs-info` (college/level filter) and `/programs-info/$programId` (college detail). | The real old URLs would be left without redirects                                                         |
| C3  | The spec asks for "Next.js/React Router" logic; the stack is TanStack Start on a Cloudflare Worker                                                                       | No Next middleware or `vercel.json`. Mirror the existing `/accreditations` → `/about` permanent redirect. |
| C4  | Master's and PhD parents only "open a sub-menu"                                                                                                                          | `/programs/master` and `/programs/phd` 404 on direct visit or breadcrumb click                            |


### A.2 Data and source of truth


| ID  | Conflict                                                                                                                                                                                          | Impact                                                                                                                                         |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| C5  | A constants file is the spec's source of truth, while `programs`, `faculties`, `program_requirements`, and `fee_schedules` exist but are readable only by members (`private.is_member`), not anon | Two sources of truth that will drift                                                                                                           |
| C6  | No faculty↔program mapping is supplied. The DB likely uses `programs.faculty_id` (one-to-many); the spec implies many-to-many.                                                                    | Unbuildable without invented data; the schema shape may be wrong                                                                               |
| C7  | Preparatory Diploma has no faculty; Honorary Doctorate isn't a study program                                                                                                                      | May violate a NOT NULL `faculty_id`; `enrollments_bill` needs fee schedules                                                                    |
| C8  | "Remove ماجستير التخصص"                                                                                                                                                                           | Referenced by `programs`, `study_plans`, `program_requirements`, `students`, `admissions`, invoice lines; protect triggers may block remapping |
| C9  | Academic-track credits are per semester (`8-12 ساعة للفصل`); the others are totals                                                                                                                | Misleading comparison; drift from `program_requirements`                                                                                       |
| C10 | Prices are exact strings (`$4,600`), but UI numbers use `Intl.NumberFormat(locale)` (Arabic-Indic digits in AR). Online payments are frozen.                                                      | Inconsistent digits; there must be no pay CTA                                                                                                  |
| C11 | The 7-faculty list vs. the `faculties` table, the `/programs-info` filter, and `ALIASES` in `site-search.ts`                                                                                      | Name drift (hamza/ta-marbuta variants), broken search                                                                                          |


### A.3 Admissions


| ID  | Conflict                                                                                                                                                                                    | Impact                                                                                                                                                                                                                                                                                                                              |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C12 | `AdmissionWizard` already exists: `/apply` → account → RHF + Zod (`ComprehensiveAdmissionSchema`) → `students` (`APP-<ts>`) + `admissions` + `student_documents`. `FileUpload` also exists. | Building new duplicates the wizard; react-dropzone adds a second upload component                                                                                                                                                                                                                                                   |
| C13 | Applicants are authenticated before the wizard; the spec sets `submitted_at` from the client clock                                                                                          | Unreliable timestamp; the spec's payload model doesn't match the real write path                                                                                                                                                                                                                                                    |
| C14 | National ID becomes optional (passport alternative)                                                                                                                                         | `national_id_registry` (PK `national_id_normalized`) gives passports no uniqueness. `students_protect_sensitive_fields` makes IDs immutable, and `profile_change_field` covers only names/email/phone, so there's no correction path. GDPR erasure ignores passports. National IDs are unencrypted at rest, so this widens the gap. |
| C15 | Faculty/major can be null, but columns may be NOT NULL; Zod-only rules violate "Postgres is the truth"                                                                                      | Failed inserts or bypassable rules                                                                                                                                                                                                                                                                                                  |
| C16 | `شهادة التعليم الأساسي (التاسع)` vs. `شهادة التعليم الأساسي / التاسع`; logic compares labels                                                                                                | Fragile logic, mismatched copy                                                                                                                                                                                                                                                                                                      |
| C17 | Zone 4 needs "Honorary PhD," but there's no program field. No eligibility matrix exists. `/admissions-info` describes age-based tracks.                                                     | Invalid applications; contradictory public content                                                                                                                                                                                                                                                                                  |
| C18 | Ninth-grade holders are typically under 18, and the wizard requires an account                                                                                                              | Consent and guardian obligations uncovered                                                                                                                                                                                                                                                                                          |
| C19 | `handle_new_user()` assigns `student` to every signup                                                                                                                                       | Honorary candidates get student-portal access                                                                                                                                                                                                                                                                                       |
| C20 | Gender adds `آخر`, removes "prefer not to say"                                                                                                                                              | Legacy rows, constraints, reports, CSV validation                                                                                                                                                                                                                                                                                   |
| C21 | Client-only file validation; the admission-docs bucket is undocumented; no `admissions.submit` rate-limit bucket                                                                            | Bypassable limits, unthrottled submissions                                                                                                                                                                                                                                                                                          |
| C22 | The spec ignores the staff side                                                                                                                                                             | `/admissions`, `/students/$id`, `/admissions-audit`, `/bulk` CSV, GDPR export, `globalSearch`, ID cards, and email templates all miss the new fields                                                                                                                                                                                |


### A.4 UI/UX


| ID  | Conflict                                                                                                                                           | Impact                                                                            |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| C23 | `from-black/80 via-black/30` breaks "semantic tokens only" (the public palette is navy/gold/cream). The hero may be the CMS `hero` block renderer. | Breaks the design rule; the change could leak to every CMS page with a hero block |
| C24 | The homepage already has "pathway steps"; `StageTimeline` exists; the spec's timeline is linear though tracks branch; node copy is missing         | Duplicate sections, name collision, invented copy                                 |
| C25 | `AppBreadcrumbs` may belong to the authenticated shell                                                                                             | Wrong shell or inconsistent styling                                               |
| C26 | Hardcoded Arabic strings; `/sitemap.xml` and `site-search.ts` not updated                                                                          | Breaks bilingual catalogs; SEO and search regress                                 |


---

## PART B — Decision Register

The plan is written against these recommendations.


| ID  | Decision                                                                                                                                          | Recommendation                                                                                                                                                        | Blocks |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| D1  | Public namespace. **A:** `/programs/*` + `/faculties/$slug`; move staff routes to `/academics/*`. **B:** `/academic-programs/*`; staff untouched. | **A.** Public URLs are permanent and indexed; staff routes are internal and config-driven.                                                                            | 2–4    |
| D2  | Public source of truth. **A:** constants + staff drift check. **B:** anon view (needs a doctrine amendment). **C:** CMS.                          | **A**                                                                                                                                                                 | 1, 3   |
| D3  | Faculty↔program mapping data and shape                                                                                                            | Many-to-many `faculty_programs`; registrar supplies the data                                                                                                          | 1, 3   |
| D4  | Representing Preparatory Diploma and Honorary                                                                                                     | `programs` rows, nullable `faculty_id`, a `program_kind` column, fee schedules                                                                                        | 1, 6   |
| D5  | Target for legacy "ماجستير التخصص" records                                                                                                        | Registrar-supplied mapping                                                                                                                                            | 1      |
| D6  | Money rendering                                                                                                                                   | Numeric value + `en-US` formatter inside `.force-ltr`; output equals the spec strings                                                                                 | 1, 3   |
| D7  | Identity model                                                                                                                                    | Registry keyed `(id_type, id_normalized)`; passport added to protect list, erasure, and export; ID fields added to `profile_change_field`; align with encryption work | 1, 6   |
| D8  | Eligibility matrix vs. age-based tracks                                                                                                           | Certificate-based matrix; rewrite `/admissions-info`                                                                                                                  | 1, 6   |
| D9  | Minor applicants                                                                                                                                  | Guardian name, phone, and consent when the certificate is `basic_education_9`                                                                                         | 6      |
| D10 | Honorary intake                                                                                                                                   | Wizard without auto-granting `student`, or a separate nomination route                                                                                                | 6      |
| D11 | Gender set and legacy rows                                                                                                                        | Admissions sign-off; migrate legacy values                                                                                                                            | 1, 6   |
| D12 | Timeline copy; fate of "pathway steps"                                                                                                            | Replace "pathway steps"; university supplies the copy                                                                                                                 | 4      |
| D13 | Hero deviations                                                                                                                                   | Approve the token overlay and `svh`; keep geometry classes exact                                                                                                      | 5      |
| D14 | Credits unit                                                                                                                                      | Explicit unit label on every card                                                                                                                                     | 1, 3   |


---

## PHASE 0 — AUDIT (READ-ONLY)

**Rule:** No source edits, migrations, or installs. Only create `docs/audit/programs-overhaul-audit.md`.

### 0.1 Baseline

1. Run the test, typecheck, and lint commands and record passing/skipped/failing counts as the baseline.
2. Compare the actual counts of migrations, route files, and server-function modules with the documentation (83 / 60 / 38). List drift since 2026-08-24.
3. List the public tokens available as `--color-*` in `src/styles.css`.
4. Record versions of `react-hook-form`, `zod`, and `@hookform/resolvers`; whether `react-dropzone` is installed; and what `FileUpload` is built on.

### 0.2 Reference inventory

Record each hit as file:line, context, and action.

```bash
rg -n "الدرجات العلمية|ماجستير التخصص|البرامج الأكاديمية"
rg -n "programs-info|/degrees|accreditations"
rg -n "AdmissionWizard|ComprehensiveAdmissionSchema|FileUpload|useDropzone"
rg -n -i "prefer.?not|أفضل عدم|gender|national_?id|passport|جواز|certificate|شهادة"
rg -n -i "hero|pathway|StageTimeline|AppBreadcrumbs|PublicShell|sitemap"
rg -n "ALIASES" src/lib/site-search.ts
rg -n "\\$[0-9],[0-9]{3}|ساعة|فصل دراسي|كلية"
rg -n "black/|white/|bg-gradient" src/routes src/components --glob '!src/components/ui/**'

```

### 0.3 Route collision audit

1. List `_authenticated/programs*`, `_authenticated/faculties*`, and the public `programs-info*` files.
2. Find every link into the staff routes: `AppSidebar`, `globalSearch` builders, notification deep links, `email_templates`, dashboard widgets, `authenticated.spec`.
3. List all `/programs-info` search-param values and `$programId` slugs (these feed the redirect map).
4. Copy the `/accreditations` redirect implementation.
5. Record current sitemap entries.

### 0.4 Database audit

```sql
-- Structure & constraints
select table_name, column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema='public' and table_name in
 ('programs','faculties','students','admissions','student_documents','fee_schedules','program_requirements','study_plans')
order by 1, ordinal_position;

select conrelid::regclass, conname, pg_get_constraintdef(oid) from pg_constraint
where conrelid::regclass::text in ('programs','faculties','students','admissions','student_documents','national_id_registry');

-- Enums
select t.typname, array_agg(e.enumlabel order by e.enumsortorder)
from pg_type t join pg_enum e on e.enumtypid=t.oid group by 1;

-- Live data vs spec
select id, name_ar, name_en, faculty_id from programs;
select id, name_ar, name_en from faculties;        -- diff vs 7 names with site-search folding
select gender, count(*) from students group by 1;

-- Triggers, policies, grants
select tgname, tgrelid::regclass, pg_get_triggerdef(oid) from pg_trigger
where not tgisinternal and tgrelid::regclass::text in ('students','admissions','student_documents','programs','national_id_registry');
select tablename, policyname, cmd, roles, qual, with_check from pg_policies
where tablename in ('students','admissions','student_documents','programs','faculties');
select grantee, table_name, privilege_type from information_schema.role_table_grants
where table_name in ('programs','faculties') and grantee in ('anon','authenticated');

-- Storage
select id, public, file_size_limit, allowed_mime_types from storage.buckets;

```

Also record:

- Bodies of `students_protect_sensitive_fields`, `admissions_protect_decision_fields`, `handle_new_user`, and any function writing `national_id_registry`.
- Rows referencing the legacy program in each table.
- `fee_schedules` vs. the 7 spec prices.
- How the landing page's anon catalog-stats count reads data.
- The admissions buckets in `rate-limit.server.ts`.
- Views or RPCs that reference gender or the legacy program.

### 0.5 Wizard audit

1. Build a field map: field, step, Zod rule, DB column, spec requirement, action.
2. Identify the **write path**: browser RLS inserts or a server function.
3. Identify the upload bucket, folder grammar, `student_documents` categories, and whether `guardUpload` is used.
4. Locate the "files not needed" list and the gender options source.

### 0.6 UI/UX overlap audit

1. **Hero:** hardcoded component or CMS `hero` block (and which pages use hero blocks)? Also the "pathway steps" implementation, sections depending on hero height, and header behaviour over the hero.
2. **PublicShell:** menu, drawer, footer, breadcrumbs, `z-index` stack.
3. `/programs-info`**:** filter UI and college detail content to reuse.
4. `/admissions-info`**:** statements contradicting the new eligibility rules.
5. `StageTimeline`**:** generic or request-specific?
6. **Conventions:** `.force-ltr`, `useDirection`, single `<h1>`.

### 0.7 Staff-side ripple audit

For `/admissions`, `/students/$id`, `/admissions-audit`, the `/bulk` CSV template, `gdpr.server`, `globalSearch`, the ID-card PDF, and email templates, record what each reads today and what must change.

### 0.8 Deliverable

The audit report contains:

- Baseline and documentation drift.
- Findings table: ID, severity, category, evidence, impact, resolution, decision.
- C1–C26 each marked Confirmed / Refuted / Changed.
- New findings.
- Redirect map draft.
- Wizard field map.
- D1–D14 with answers left blank.

**STOP.** Summarize Blocker and High findings.

---

## PHASE 1 — DATA FOUNDATION

**Depends on:** D2–D8, D11, D14

### 1.1 Catalog module

Create `src/lib/academic-programs.ts` (pure, isomorphic, kebab-case per repo convention).

```ts
export const PROGRAM_SLUGS = ['preparatory-diploma','bachelor','master-qualifying','master-academic',
  'phd-qualifying','phd-academic','honorary-doctorate'] as const;
export const CERTIFICATE_CODES = ['basic_education_9','secondary_general','preparatory_diploma',
  'bachelor','master_qualifying','master_academic'] as const;

export interface AcademicProgram {
  slug: ProgramSlug; route: string;
  kind: 'preparatory'|'undergraduate'|'graduate'|'honorary';
  track: 'general'|'qualifying'|'academic'|'honorary';
  level: 0|1|2|3|null;                      // null = honorary, off-track
  i18nKey: string; durationKey?: string;
  credits?: { i18nKey: string; unit: 'total'|'perSemester' };
  totalCostUsd: number;                     // 1000, 4600, 4400, 5400, 5400, 6400, 4000
  requirementKey: string;
  eligibleCertificates: CertificateCode[];  // D8
  requiresMatchingMajor: boolean;
  requiresFacultySelection: boolean;
}
export const ACTIVE_FACULTIES = [/* 7: slug, i18nKey, lucide icon */] as const;
export const FACULTY_PROGRAMS: ReadonlyArray<[string, ProgramSlug]> = [/* D3 data only */];
export const formatProgramCost = (usd: number) => `$${new Intl.NumberFormat('en-US').format(usd)}`;

```

The colocated test asserts:

- Exactly 7 programs and 7 faculties.
- `formatProgramCost` equals each spec string exactly.
- Mapping entries reference valid slugs.
- Honorary has no duration or credits.
- Every certificate code has AR and EN labels.

### 1.2 i18n

Add `programs.*`, `faculties.*`, `admission.certificates.*`, `admission.gender.*`, and `admission.errors.*` to both catalogs. AR values equal the spec strings, with the unified certificate label (C16).

### 1.3 Migrations

Each migration has a rollback note and a staging dry run with before/after row counts.

1. **Programs (D4):** nullable `faculty_id`; add `program_kind`; insert Preparatory Diploma and Honorary rows with fee schedules.
2. `faculty_programs` **(D3):** PK `(faculty_id, program_id)`; RLS on; SELECT for `private.is_member`; writes for staff/super_admin; grants match policies.
3. **Legacy remap (D5):** runs as service role. Confirm no protect trigger skips rows; write one audit row with counts.
4. **Admissions:** add `target_program_id`, `prior_certificate` (enum `prior_certificate_code`), and guardian fields (D9). Make `faculty_id`/`major_id` nullable. Add `client_submitted_at`; `submitted_at default now()` is authoritative.
5. **Identity (D7):**
  - Add `passport_number` + generated `passport_number_normalized` (reusing intake normalization).
  - Same-row CHECK: `national_id is not null or passport_number is not null`.
  - Registry keyed `(id_type, id_normalized)`.
  - Passport added to `students_protect_sensitive_fields` and the `self-service-guards.ts` mirror.
  - `profile_change_field` gains `national_id` and `passport_number`.
6. **Gender (D11):** constraint/enum update plus legacy-row migration.
7. **Trigger** `admissions_assert_program_fields` (a trigger because it reads `programs`). It raises:
  - `ADMISSION_INELIGIBLE:` when the certificate isn't eligible.
  - `ADMISSION_FACULTY_REQUIRED:` when faculty selection is required and faculty/major are null.
  - `ADMISSION_PORTFOLIO_REQUIRED:` at finalization for honorary without a portfolio.

**Acceptance:** live RLS test scripts pass for every new policy; pages load for student, staff, and anon (missing-grant check); existing `/students/$id` and `/admissions` records still load.

### 1.4 GDPR and drift

- `gdpr.server`: export includes passport and guardian fields; erasure nulls the passport and deletes registry entries of both types.
- Staff-only `checkProgramCatalogDrift` uses a pure, tested comparator of constants vs. `programs`, `program_requirements`, and `fee_schedules`, shown as a panel in `/administration`.

**STOP.**

---

## PHASE 2 — ROUTING, REDIRECTS, NAVIGATION

**Depends on:** Phase 1, D1

### 2.1 Relocate staff routes (D1-A)

1. Move `_authenticated/programs` → `_authenticated/academics/programs` and `_authenticated/faculties` → `_authenticated/academics/faculties`.
2. Update `AppSidebar`, `globalSearch` builders, notification links, email templates, dashboard widgets, and `authenticated.spec`.
3. The public `/programs` page shows signed-in staff a cosmetic link to the new staff location.

### 2.2 Public routes (SSR)

```
/programs                        overview + college/level filter carried from /programs-info
/programs/preparatory-diploma    /programs/bachelor
/programs/master                 index: qualifying vs academic (C4)
/programs/master/qualifying      /programs/master/academic
/programs/phd                    index
/programs/phd/qualifying         /programs/phd/academic
/programs/honorary-doctorate
/faculties/$facultySlug          replaces /programs-info/$programId; notFound() on bad slug

```

### 2.3 Redirects

- Use the exact `/accreditations` pattern.
- Mappings:
  - `/programs-info` → `/programs`, with search params translated (e.g. `?level=bachelor` → `/programs/bachelor`; legacy level → its D5 target).
  - `/programs-info/$programId` → `/faculties/$facultySlug` via the explicit slug map.
  - `/degrees/*` only if the audit found inbound references.
- Verify with `curl -I` on `bun run dev` (`:8080`) and the Worker preview: 301 with the correct `Location`.

### 2.4 Navigation config

`src/lib/public-navigation.ts` is the single source for header, drawer, footer, and breadcrumbs: 5 root items under `nav.academicPrograms`, exactly 2 children each under Master and PhD, parents linking to their index pages.

### 2.5 Desktop dropdown

Radix `NavigationMenu`; submenus open toward the inline end; chevrons mirror via `useDirection`; keyboard support (arrows, `Esc`, focus return); `z-index` above the hero and below dialogs.

### 2.6 Mobile drawer

Accordion with at most 2 levels, tap targets ≥ 44px, a "view all" link per parent, closes on navigation.

### 2.7 Footer and breadcrumbs

- Footer: the 7 leaf links.
- Breadcrumbs: reuse `AppBreadcrumbs` if shell-agnostic, otherwise a thin public wrapper. No second breadcrumb component.

### 2.8 Sitemap and search

- Update `/sitemap.xml`.
- `site-search.ts`: index the new pages; add an alias so `الدرجات العلمية` finds `البرامج الأكاديمية`; remove the legacy track; ensure `الدكتوراه`/`الدكتوراة` fold together. Extend its tests.

### 2.9 Legacy strings

Clear every inventory hit.

**Acceptance:** zero legacy-string hits outside `ALIASES` and migrations; redirects pass; staff sidebar reaches relocated routes; `authenticated.spec` passes.

**STOP.**

---

## PHASE 3 — PROGRAM AND FACULTY PAGES

**Depends on:** Phase 2, D3, D6, D14

1. **Program template:** one template driven by slug.
  - Key-facts card: duration, credits with unit label, cost via `formatProgramCost` in `.force-ltr`, requirement.
  - Absent fields are not rendered (Honorary).
  - Only CTA is "قدّم الآن" → `/apply`; no payment CTA.
2. **Faculty grid:** data from `FACULTY_PROGRAMS` only. Card = icon, name, `[استكشف تخصصات الكلية]` → `/faculties/$facultySlug#majors`. `EmptyState` when unmapped; never show all faculties as a fallback.
3. **Faculty pages:** reuse the `/programs-info` college content. Pill badges at the top of the curriculum section use track-specific labels (`[ماجستير أكاديمي]`), are real links, and have visible focus.
4. **Integrity test:** every `(faculty, program)` pair appears on both sides.
5. **Content:** align `/admissions-info` with D8, via the CMS if it's CMS-driven.

**Acceptance:** integrity test passes; prices match the spec exactly in both locales; `public.spec` covers every new route.

---

## PHASE 4 — PROGRAM PATHWAY TIMELINE

**Depends on:** Phase 3, **D12** (blocked until copy is supplied)

1. New component `ProgramPathway`. Reuse `StageTimeline` internals only if the audit found them generic.
2. Branching structure: Diploma → Bachelor → (Master Qualifying → PhD Qualifying) / (Master Academic → PhD Academic). Honorary is shown separately, off-track.
3. Layout: horizontal toward the inline end on desktop, vertical on mobile, token-colored connectors.
4. Nodes are `<button>`s. Desktop opens a `Popover`, mobile a `Drawer`. Content: definition, level, catalog facts, `[استكشف الدرجة]`. Radix focus trap; respect `prefers-reduced-motion`.
5. Replace the homepage "pathway steps" section.

---

## PHASE 5 — HERO

**Depends on:** 0.6, D13. Can run in parallel with Phases 3–4.

1. **Scope:** if the hero is the CMS `hero` block, add `variant="landing"` so only the homepage changes; otherwise edit the component.
2. **Classes:**
  - Wrapper (exact): `relative w-full overflow-hidden min-h-[550px] max-h-[800px] h-[75vh]`, plus `supports-[height:100svh]:h-[75svh]`.
  - Image (exact): `w-full h-full object-cover object-[50%_20%] lg:object-[50%_15%]`.
  - Overlay, tokenized (C23): `absolute inset-0 bg-linear-to-t from-public-navy/80 via-public-navy/30 to-transparent`. Define `--color-public-navy` in `@theme` if missing.
  - Text container: `relative z-10`.
3. **Performance:** `fetchpriority="high"`, explicit dimensions, `srcset`, no lazy loading. Cairo/Roboto rhythm stable on language toggle.
4. Fix sections that depended on the old height.
5. **Screenshots** at 360×640, 390×844, 844×390, 768×1024, 1366×768, 1920×1080, 2560×1080, 3440×1440 in AR/EN and light/dark: focal point intact, WCAG AA contrast.

---

## PHASE 6 — ADMISSION WIZARD EXTENSION

**Depends on:** Phase 1, D7–D11. **Extend** `AdmissionWizard`**; do not build a new form.**

### 6.1 Steps


| Step                         | Adds                                                              |
| ---------------------------- | ----------------------------------------------------------------- |
| البيانات الشخصية             | national ID + passport (either/or), gender, guardian block (D9)   |
| الخلفية الأكاديمية والبرنامج | `targetProgram`, `priorCertificate`, faculty, major (conditional) |
| الوثائق                      | 3 fixed zones + conditional portfolio                             |
| المراجعة والإرسال            | summary with edit links                                           |


Use `shouldUnregister: false` and `trigger(stepFields)` per step.

### 6.2 Schema

Extend `ComprehensiveAdmissionSchema` in `admissions.schemas.ts`. Reuse the intake normalizer (converts ٠–٩ to digits, trims) for both ID types.

```ts
.superRefine((d, ctx) => {
  if (!d.nationalId && !d.passportNumber) {
    const message = 'يرجى إدخال الرقم الوطني أو رقم جواز السفر';
    ctx.addIssue({ code: 'custom', path: ['nationalId'], message });
    ctx.addIssue({ code: 'custom', path: ['passportNumber'], message });
  }
  const p = getProgram(d.targetProgram);
  if (!p.eligibleCertificates.includes(d.priorCertificate))
    ctx.addIssue({ code: 'custom', path: ['targetProgram'], message: t('admission.errors.notEligible') });
  if (p.requiresFacultySelection && d.priorCertificate !== 'basic_education_9') {
    if (!d.facultyId) ctx.addIssue({ code: 'custom', path: ['facultyId'], message: t('admission.errors.facultyRequired') });
    if (!d.majorId)   ctx.addIssue({ code: 'custom', path: ['majorId'], message: t('admission.errors.majorRequired') });
  }
  if (d.priorCertificate === 'basic_education_9' && !d.guardian?.consent)
    ctx.addIssue({ code: 'custom', path: ['guardian','consent'], message: t('admission.errors.guardianConsent') });
  if (d.targetProgram === 'honorary-doctorate' && !d.documents.portfolio)
    ctx.addIssue({ code: 'custom', path: ['documents','portfolio'], message: t('admission.errors.portfolioRequired') });
})

```

### 6.3 Conditional behaviour

- `watch('priorCertificate')` compares **codes**, never labels.
- In a `useEffect`, when the value is `basic_education_9`:
  - `setValue('facultyId', null, { shouldValidate: true, shouldDirty: true })` and the same for `majorId`.
  - Lock `targetProgram` to `preparatory-diploma`.
  - Show the guardian block.
- Clear major on faculty change; clear portfolio when not honorary.
- The program dropdown lists only eligible programs. Hidden fields are unmounted, not CSS-hidden.
- Gender, exact: `[{ label: 'ذكر', value: 'male' }, { label: 'أنثى', value: 'female' }, { label: 'آخر', value: 'other' }]`, labels via i18n.
- The certificate list adds `basic_education_9` and `secondary_general`.
- Delete the "files not needed" list.

### 6.4 Uploads

1. Rebuild `FileUpload` internals on `react-dropzone` so there is one upload component: 
  ```tsx
  accept={{ 'application/pdf': ['.pdf'], 'image/png': ['.png'], 'image/jpeg': ['.jpg','.jpeg'] }}maxSize={5242880}maxFiles={1}multiple={false}

  ```
  Arabic rejection errors, keyboard activation, `aria-live` error region.
2. Zones:
  - `صورة عن الهوية أو جواز السفر`
  - `صورة عن آخر شهادة علمية`
  - `صورة شخصية بخلفية بيضاء`
  - `السيرة الذاتية وملف الإنجازات` (honorary only)
3. Storage: the bucket and folder grammar from 0.5, new `student_documents` categories, and `guardUpload` before each upload.
4. Finalization re-validates on the server: size ≤ 5MB, magic bytes (`%PDF`, PNG, JPEG), all required categories present. Set bucket `file_size_limit` and `allowed_mime_types` if the bucket is dedicated.

### 6.5 Submission

1. If the audit found browser inserts, move to `submitAdmission` (`admissions.functions.ts` → `admissions.server.ts`) with `requireSupabaseAuth`; `userId` from `claims.sub` only.
2. New rate-limit bucket `admissions.submit` (proposal: 3/hr).
3. The client appends `submitted_at: new Date().toISOString()`; the server stores it as `client_submitted_at`, and DB `now()` is authoritative.
4. Map `ADMISSION_*:` trigger errors to `fail('invalid_input')`.
5. `recordAudit('admission.submitted', { target_program, prior_certificate, id_type })` with no raw IDs; visible in `/admissions-audit`.
6. Bilingual confirmation via `email.server` → `email_outbox`.
7. Honorary (D10): no automatic `student` role.
8. Everything behind `FEATURE_FLAGS.admissionsV2`.

### 6.6 Staff side

- `/admissions` and `/students/$id` show target program, certificate, identity type, guardian, and portfolio.
- `/bulk` CSV: new columns, new gender set, BOM kept.
- GDPR per 1.4.
- `globalSearch` excludes both ID numbers.
- ID card falls back to passport.
- Email templates updated.

### 6.7 UX

Focus the first invalid field on a failed step; disable submit while pending; show the `APP-<ts>` reference on success; never persist IDs or files in drafts.

**Acceptance:** Phase 8 wizard cases pass with the flag on; with it off, the old flow is unchanged.

---

## PHASE 7 — i18n, RTL, ACCESSIBILITY, TOKENS

1. A test diffs the AR and EN catalog key sets.
2. Lint passes; no physical direction utilities outside `src/components/ui`.
3. Chevrons mirror via `useDirection`; prices, credits, and IDs use `.force-ltr`.
4. No hardcoded colors in new code; dark mode checked on the hero, dropdown, cards, badges, timeline, and wizard.
5. Single `<h1>`, landmarks, focus traps, status shown by color plus label.
6. Toggle language on every new page: layout mirrors, nothing overflows.

---

## PHASE 8 — TESTING AND ROLLOUT

### 8.1 Vitest

- **Catalog:** module rules, bidirectional integrity, drift comparator, redirect map, search aliases.
- **Wizard schema matrix:**


| Case                                        | Expected                                    |
| ------------------------------------------- | ------------------------------------------- |
| Both IDs empty                              | Exact spec message on both fields           |
| National ID only / passport only            | Pass                                        |
| Arabic digits in an ID                      | Normalized, pass                            |
| `basic_education_9` + no faculty + consent  | Pass; program locked to preparatory diploma |
| `basic_education_9` without consent         | Guardian error                              |
| `secondary_general` + bachelor + no faculty | Faculty and major errors                    |
| `basic_education_9` → master-academic       | Eligibility error                           |
| Honorary without portfolio                  | Portfolio error                             |
| File of 5,242,881 bytes                     | Size error                                  |
| Gender `prefer_not`                         | Enum error                                  |


### 8.2 Database

Live RLS scripts for:

- `faculty_programs` policies.
- CHECK rejects a row with neither ID.
- Trigger rejects ninth grade → PhD and bachelor without faculty.
- Client update of `passport_number` is blocked.
- Duplicate passport is rejected.
- Erasure nulls the passport.

### 8.3 Playwright

- `public.spec`**:** navigation in AR/EN on desktop and mobile, redirects, program and faculty pages, timeline via keyboard, hero at 3 viewports.
- `journeys.spec`**:** passport-only, ninth grade → preparatory diploma, bachelor, honorary with portfolio; server rejects a >5MB file and a renamed `.docx`.
- `authenticated.spec`**:** relocated staff routes; review panel shows the new fields.

### 8.4 Gates

CI green (lint, typecheck, `check-workflow-nulls.sh`, unit tests); passing count ≥ baseline plus new tests.

### 8.5 Rollout

1. Migrations: staging dry run with counts, then production in a low-traffic window.
2. Catalog module and i18n.
3. **One release:** staff relocation, public routes, redirects, navigation, sitemap, search.
4. Program and faculty pages; `/admissions-info` alignment.
5. Timeline.
6. Hero.
7. Staff-side updates, then the wizard flag for staff test accounts, then public.
8. Seven days of monitoring: `/security-audit` denials, `/admissions-audit`, 404s on old URLs, `email_outbox` failures.

### 8.6 Rollback

- Wizard flag off; the schema changes are additive and nullable.
- Routes and navigation revert as one release.
- Migration rollback is rehearsed on staging.

---

## Dependency Map


| Phase      | Blocked by         | Parallel with |
| ---------- | ------------------ | ------------- |
| 0 Audit    | —                  | —             |
| 1 Data     | D2–D8, D11, D14    | 5             |
| 2 Routing  | 1, D1              | 5             |
| 3 Pages    | 2, **D3**, D6      | 5, 6          |
| 4 Timeline | 3, **D12**         | 5, 6          |
| 5 Hero     | 0, D13             | 1–4           |
| 6 Wizard   | 1, **D7–D10**, D11 | 3, 4          |
| 7 Polish   | 2–6                | —             |
| 8 Rollout  | 7                  | —             |


## Definition of Done

1. C1–C26 are resolved or deferred with a written reason.
2. D1–D14 are answered and recorded.
3. No invented data: faculties, mappings, prices, definitions, and eligibility all trace to an approved source.
4. Every UI rule has a DB-level counterpart.
5. The staff side reflects every new applicant field.
6. CI is green and the test count is above the baseline.
7. The rollout checklist, including seven days of monitoring, is complete.