# Phase 0 Audit — Academic Programmes Overhaul (read-only)

Date: 2026-09-16. No source edits, migrations, or installs were made for this audit.

## 0.1 Baseline gates

| Gate | Result |
| --- | --- |
| `bunx tsgo --noEmit` | pass, 0 errors |
| `bunx vitest run` | 56 files passed, 1 skipped; 868 tests passed, 9 skipped |

Passing tests must never fall below **868** in later phases.

### Drift vs. the 2026-08-24 documentation

| Item | Documented | Actual | Note |
| --- | --- | --- | --- |
| migrations | 83 | 134 | +51 since the doc |
| route files | 60 | 125 | includes the new public degree routes and `/api/mobile/v1/*` |
| `*.functions.ts` modules | 38 | 50 | +12 |

### Form/upload stack

`react-hook-form ^7.71.2`, `zod ^3.24.2`, `@hookform/resolvers ^5.2.2`. **`react-dropzone` is not installed** — the spec's dropzone requirement must be met with the existing `FileUpload` / `ApplicantDocumentUploads` components (plain `<input type="file">`), otherwise we add a second upload stack (C12 confirmed).

### Public design tokens

`src/styles.css` exposes shadcn tokens (`--color-background/foreground/card/popover/primary/secondary/muted/accent/destructive/border/input/ring`, sidebar family) plus the PIU brand set: `navy`, `navy-deep`, `navy-panel`, `gold`, `gold-bright`, `cream`, `brand`, `brand-deep`, `brand-pressed`, `crimson`, `crimson-deep`, `crimson-soft`, `ink`, `paper`, `brand-ink`, `line`, `surface`, `live`. No new colours are needed for the overhaul.

## 0.2 / 0.3 Route and reference inventory

Public degree surface already exists (built in earlier waves):

```
degrees.index, degrees.bachelor, degrees.preparatory-diploma, degrees.honorary,
degrees.master{,.qualifying,.academic,.specialisation}, degrees.phd{,.qualifying,.academic},
programs-info{,.index,.$programId}, admissions-info, admission-policy, apply, m/admission
```

Authenticated staff routes still own `_authenticated/programs.tsx` and `_authenticated/faculties.tsx`.

- **C1 confirmed:** the public namespace `/programs/*` would collide with the staff `/programs` route. The live public catalogue is `/programs-info`, so **Decision D1 option A (rename staff routes) is not required** — recommendation: keep the existing public prefixes (`/degrees/*`, `/programs-info`) and drop the spec's `/programs/*` namespace. This avoids touching staff deep links, sidebar entries, notification links, and `authenticated.spec`.
- **C2 confirmed:** legacy public URLs are `/programs-info` and `/programs-info/$programId`; `/degrees/*` now exists, so no redirect debt except `degrees.master.specialisation` (already redirecting) and the retired Tourism URLs (already redirected).
- **C3 confirmed:** redirects are implemented in-route (mirror `src/routes/accreditations.tsx` → `/about`). No middleware layer exists.
- **C4 already solved:** `degrees.master.tsx` and `degrees.phd.tsx` are real pages, not menu-only parents.
- Legacy label `ماجستير التخصص` survives only in `src/i18n/ar.json` (3 keys) — **no database rows** carry it (see 0.4), so C8 is a copy task, not a data migration.

Files referencing the public catalogue: `src/lib/public-nav.ts`, `src/lib/program-filters.ts`, `src/lib/site-search.ts`, `src/routes/index.tsx`, `sitemap[.]xml.ts`, `src/server.ts`, `DegreeColleges.tsx`, `FacultyGrid.tsx`, `FacultyHero.tsx`, `HeroSection.tsx`, `PathwayWizard.tsx`, `PathwayNavigator.tsx`.

## 0.4 Database audit

| Fact | Value |
| --- | --- |
| `faculties` rows | 8 (7 official + retired `College of Tourism and Hospitality Management`) |
| `programs` rows | 40, all `degree_level = 'bachelor'`, `faculty_id NOT NULL` |
| rows named `ماجستير التخصص` | **0** |
| `program_requirements` rows | 0 |
| `fee_schedules` rows | 4 (spec lists 7 prices → gap) |
| `students` / `admissions` rows | 5 / 2 |
| `students.gender` column | **does not exist** (gender lives on `admissions` only) |
| storage buckets | `media`, `private-docs`, `avatars`, `submissions` (all private, no size limit), `applicant-docs` (private, 5 MB) |

`public.programs` columns: `id`, `faculty_id` (NOT NULL), `name_ar`, `name_en`, `code`, `degree_level`, `created_at`.

Policies on `programs`/`faculties`: `Public read … SELECT` for `anon`+`authenticated`, `Admins manage … ALL` for `authenticated`.
**Risk found:** table ACLs grant `anon` full `arwdDxtm` on both tables. Writes are blocked only by RLS (no anon write policy). Later phases should narrow these grants to `SELECT` for `anon`.

`admissions` constraints already reflect the completed application work: gender `male|female|other` (NOT VALID), identity present (`applicant_national_id_hash OR passport_no`, NOT VALID), certificate levels including `basic_education_9`/`general_secondary`, target degree levels `preliminary_diploma|bachelor|master_qualification|academic_master|doctorate_qualification|academic_doctorate`, `source in (public, staff)`.
Application columns present: `submitted_at`, `doc_identity_path`, `doc_certificate_path`, `doc_photo_path`, `passport_no`, `prior_certificate_level`, `program_id`, `target_specialization_other`, `term_id`, `gender`.

`students` triggers: `students_protect_sensitive_fields`, `students_set_updated_at` (C14 immutability confirmed).

## 0.5 Wizard audit

Two write paths exist:

1. **Public, account-free:** `PublicApplicationForm` → `ApplicationFields` → `admissions-crm.functions.ts` → `admissions-crm.server.ts`. `submitted_at` is set **server-side** (`new Date().toISOString()`), so C13 is resolved. Documents go to private `applicant-docs` via `ApplicantDocumentUploads` (PDF/PNG/JPG, 5 MB, no re-encoding), reviewer read via `public.is_intake_reviewer`.
2. **Authenticated:** `AdmissionWizard` + `src/lib/admissions.schemas.ts` → `students` + `admissions` + `student_documents`.

Gender is now three-choice in both paths. Duplication remains: two schemas, two field trees, two upload components — the main consolidation target for later phases.

## 0.6 Findings that change the plan

1. Drop the spec's `/programs/*` namespace (D1 → keep current public prefixes). Removes the biggest refactor and all staff-route risk.
2. C8 (legacy master programme) is copy-only; no registrar remap data needed → **D5 unblocks**.
3. `programs` holds only bachelor specialisations; degree-level catalogue data (master, doctorate, preparatory, honorary) is still constants-driven (D2 option A stands). A `program_kind`/`degree_level` extension plus fee schedules is needed for D4.
4. Still blocked on the university: faculty↔programme mapping for non-bachelor levels (D3), timeline copy (D12), hero sign-off (D13), the 3 missing fee schedules, and accreditation/scholarship claim gates.
5. New security follow-up (not in the original plan): narrow `anon` grants on `programs`/`faculties` to `SELECT`, and validate the two `NOT VALID` admissions constraints once legacy rows are checked.

**STOP** — awaiting approval before Phase 1.
