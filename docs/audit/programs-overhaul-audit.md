# Academic Programmes Overhaul — Phase 0 Audit (read-only)

Date: 2026-09-16. No source files, migrations, or dependencies were changed.

## 0.1 Baseline

| Item | Documented (2026-08-24) | Actual now |
| --- | --- | --- |
| Migrations | 83 | **133** (`supabase/migrations`) |
| Route files | 60 | **121** (`src/routes`) |
| `*.functions.ts` modules | 38 | **50** |
| Typecheck (`tsgo --noEmit`) | — | clean, 0 errors |
| Vitest | — | **56 files passed, 1 skipped; 868 tests passed, 9 skipped** |

Dependencies: `react-hook-form ^7.71.2`, `zod ^3.24.2`, `@hookform/resolvers ^5.2.2`,
`@tanstack/react-start ^1.168.26`. **`react-dropzone` is NOT installed** — the existing
`src/components/common/FileUpload.tsx` is a hand-rolled hidden `<input type="file">` with
`uploadFile()` from `src/lib/storage.ts` (size/MIME guard + `guardUpload` rate limit).

## 0.2 / 0.3 Reference and route inventory

- Legacy Arabic strings: `الدرجات العلمية` / `ماجستير التخصص` appear **only in `src/i18n/ar.json`** (9 hits) — no component hardcodes them. Cheap to rename.
- Public degree routes today: `degrees.index`, `degrees.preparatory-diploma`, `degrees.bachelor`, `degrees.master` (+ `master.academic`, `master.qualifying`, `master.specialisation`), `degrees.phd`. **No PhD track pages, no honorary page.**
- Public college routes: `programs-info`, `programs-info.index` (level+college filter), `programs-info.$programId` (college detail).
- Staff routes that collide with the spec's public namespace: `_authenticated/programs.tsx`, `_authenticated/faculties.tsx` — **C1 confirmed**.
- Inbound references to migrate: `src/lib/public-nav.ts`, `src/lib/site-search.ts`, `src/routes/sitemap[.]xml.ts`, `src/routes/index.tsx`, `src/server.ts`, `src/components/public/home/{HeroSection,FacultyGrid,PathwayNavigator,PathwayWizard}.tsx`, `src/components/public/faculty/FacultyHero.tsx`, `src/lib/mobile-router-guard.test.ts`.
- Redirect pattern to copy: `src/routes/accreditations.tsx` (permanent redirect to `/about`).

## 0.4 Database findings

- `public.programs`: **40 rows, all `degree_level = 'bachelor'`**, spread over the 7 active faculty codes. **There is no master, doctorate, diploma, or honorary row at all.**
- `public.faculties`: 8 rows — `CCA, CIBA, CPSD, MCT, CEPS, CHSS, CDIS` plus retired `THM`.
- `public.program_requirements`: **0 rows**. `public.fee_schedules`: 4 rows (does not cover the 7 spec prices).
- Anon access: `has_table_privilege('anon', 'programs'/'faculties', 'SELECT') = true`, with `Public read programs` / `Public read faculties` SELECT policies for `{anon,authenticated}`. Public pages already read the catalogue directly through the browser anon client (`MetricsStrip`, `FacultyGrid`).
- `public.admissions` already carries the electronic-form fields: bilingual name parts, `passport_no`, `prior_certificate_*`, `target_degree_level`, `target_faculty_id`, `target_specialization_other`, `date_of_birth`, encrypted national-ID trio. `created_at NOT NULL`; **no `submitted_at` and no document columns**.
- CHECK constraints: `prior_certificate_level` allows only `institute, diploma, bachelor, academic_master, professional_master, academic_doctorate, professional_doctorate` — **no `basic_education_9`, no `secondary_general`**. `target_degree_level` has the 6 spec values (no honorary).
- No CHECK requiring national ID **or** passport. `national_id_registry` is keyed on `national_id_hash` only — passports have no uniqueness path.
- `profile_change_field` enum = `full_name_ar, full_name_en, email, phone` — no identity fields, so there is no correction path for a mistyped ID.
- Gender: `admissions.gender` holds only `female` and `null` today (2 application rows, 5 students), so narrowing the option set is low-risk data-wise.
- Buckets: `media`, `private-docs`, `avatars`, `submissions` — all private, **no per-bucket size limit and no dedicated applicant-documents bucket**.
- Triggers on `admissions`: `admissions_protect_decision_fields`, `admissions_set_updated_at`. No eligibility trigger.
- Rate limiting already includes `admissions.public_apply` (5 / hour); there is **no** `admissions.submit` bucket for the authenticated wizard.

## 0.5 Intake audit — two parallel paths exist

1. `src/components/admissions/AdmissionWizard.tsx` — **authenticated**, 5 steps, RHF + `ComprehensiveAdmissionSchema`, browser inserts into `students` (`APP-<ts>`), `admissions`, `student_documents`; uploads to the `private-docs` bucket under `<userId>/admissions` via `FileUpload`. Gender has **4** options including "prefer not to say"; documents are two required uploads (ID, certificate) — no personal photo.
2. `src/components/admissions/PublicApplicationForm.tsx` — **account-free**, 5 steps (`personal, record, target, contact, documents`), writes through the public apply server function; step 5 is a **read-only checklist** (`idCopy, passport, certificate, photo`) with the "no upload needed" note. National ID is stripped from the localStorage draft.

The spec's field list matches path 2, while the existing upload plumbing lives in path 1 — the phases must state which path becomes canonical.

## 0.6 UI/UX overlap

- The homepage hero is the hardcoded `src/components/public/home/HeroSection.tsx` (min-h `65svh` / `55vh` / `70vh`, `object-cover object-center`, tokenised navy gradient, Ken Burns motion). `CmsBlocks` also renders a separate `hero` block used by CMS pages — **C23 scope: HeroSection only**.
- The homepage already renders `PathwayNavigator` **and** `PathwayWizard` — the spec's timeline duplicates both (**C24 confirmed**).
- `site-search.ts` `ALIASES` covers bachelor/master/doctorate/diploma but has **no alias for `الدرجات العلمية` → `البرامج الأكاديمية`** and still lists faculties the university does not run (medicine, pharmacy, engineering, law).

## Conflict verdicts

| ID | Verdict | Note |
| --- | --- | --- |
| C1 | Confirmed | staff `/programs`, `/faculties` exist |
| C2 | Changed | both `/degrees/*` **and** `/programs-info/*` are live legacy URLs |
| C3 | Confirmed | mirror the `/accreditations` redirect |
| C4 | Confirmed | `/degrees/phd` has no track pages |
| C5 | **Refuted** | anon already has SELECT grants + policies on `programs`/`faculties` |
| C6 | Confirmed, worse | `programs.faculty_id` is one-to-many **and** only bachelor rows exist |
| C7 | Confirmed | `faculty_id` is nullable, so diploma/honorary rows are insertable; fees are missing |
| C8 | **Refuted** | no `ماجستير التخصص` row exists in `programs`; it is a route + i18n string only |
| C9, C14, C16, C20, C21 | Confirmed | see 0.4 |
| C10 | Confirmed | no price data in the catalogue; online payments frozen |
| C11 | Confirmed | retired `THM` still in `faculties`; search aliases stale |
| C12, C13 | Confirmed | two intake paths; client-side timestamps |
| C15 | Refuted in part | `admissions.target_faculty_id` and `program_id` are already nullable |
| C17, C18, C19, C22 | Confirmed | no honorary field, no eligibility matrix, `handle_new_user` grants `student` |
| C23 | Confirmed | hardcoded hero + separate CMS hero block |
| C24, C25, C26 | Confirmed | duplicate pathway sections; sitemap and search need updating |

## New findings

| ID | Severity | Finding |
| --- | --- | --- |
| N1 | **Blocker** | The catalogue holds no graduate/diploma/honorary programmes and `program_requirements` is empty, so a live-catalogue faculty↔programme grid can only ever show bachelor data. D3 needs registrar data before Phases 1 and 3 can be honest. |
| N2 | **Blocker** | Two intake surfaces (authenticated wizard, account-free form) both write applications. Phase 6 must name one as canonical or the new rules land in only one of them. |
| N3 | High | `react-dropzone` is absent; the plan's upload spec either installs it or the existing `FileUpload` is extended (preferred — one upload component). |
| N4 | High | No applicant-documents bucket with MIME/size limits; visitor uploads need an insert-only storage policy before Phase 6. |
| N5 | Medium | Retired `THM` faculty is still a live row and inflates any catalogue-derived count that is not filtered. |
| N6 | Medium | Documentation drift is large (133 vs 83 migrations), so the doc-derived conflict list is only partly reliable — this audit supersedes it. |

## Redirect map draft

| From | To |
| --- | --- |
| `/degrees` | `/programs` |
| `/degrees/preparatory-diploma` | `/programs/preparatory-diploma` |
| `/degrees/bachelor` | `/programs/bachelor` |
| `/degrees/master` | `/programs/master` |
| `/degrees/master/academic` | `/programs/master/academic` |
| `/degrees/master/qualifying` | `/programs/master/qualifying` |
| `/degrees/master/specialisation` | `/programs/master/qualifying` (track removed) |
| `/degrees/phd` | `/programs/phd` |
| `/programs-info` (+ `?level`/`?college`) | `/programs` with translated params |
| `/programs-info/$programId` | `/faculties/$facultySlug` |

## Decisions still unanswered

D1–D14 remain open. The ones that block the next phase: **D3** (faculty↔programme data, blocked by N1), **D5** (target for the removed specialisation track — no DB rows, so this is a URL decision only), **D7–D11** (identity, eligibility, minors, honorary intake, gender), **D12** (timeline copy), and the choice implied by **N2**.
