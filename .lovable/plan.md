# Populate PIU Syria & Gulf real content

Use the piu-syr.education page-by-page breakdown as the authoritative data source and load it into the existing database and public pages. No new tables or routes — only content, seed rows, and localized copy.

## 1. Faculties & programs (SIS seed)

Insert bilingual (AR/EN) rows into `public.faculties` and `public.programs` matching the 7 colleges + their specialty tracks:

- Computing and Artificial Intelligence (13 tracks)
- Media and Communication Technologies (4)
- Developmental Islamic Studies (9)
- Educational and Psychological Sciences (8)
- International Business and Administration (14)
- Humanities and Social Sciences (9)
- Tourism and Hospitality Management (6)

Each specialty becomes a `programs` row tagged with degree level (`bachelor` by default; also add `preliminary_diploma`, `master_engineering`, `master_science`, `doctorate_engineering`, `doctorate_science`, `honorary_doctorate` as program-level entries where applicable, per the credit-hour/duration rules from the source).

Skip `courses` seeding (out of scope — that's per-program curriculum design).

## 2. Knowledge base (grounds the AI Assistant)

Insert ~25 `public.knowledge_base` rows (AR + EN pairs) covering:
- Blended learning model & three tracks (Diploma, Bachelor, PostGraduate)
- Admission requirements per degree level (age, credential, credits, duration)
- Preliminary Diploma details (15 credit hours, age 17+)
- Bachelor rules (120 credits, 2+ years, age-based tracks 18/19/20)
- Master's Engineering vs Science differences (36 vs 42 credits)
- Doctorate Engineering vs Science
- Honorary Doctorate (10 conditions)
- Accreditations: ASIC (June 2021), CHEA, INQAAHE, AAU (June 2021), UNESCO partnership via INQAAHE
- Vision, Mission, 7 University Goals
- Fees & 3-step onboarding ($100 registration fee flow)
- Department contacts (5 depts with emails & phones)
- FA25/FAL25 admission cycles & Feb 17 2025 registration opening
- Jan 3 2026 semester competition + 100%/50% scholarship policy
- Russia / Southern Federal University Master's partnership

## 3. CMS news posts

Insert 5 `public.cms_pages` rows (bilingual) for the News page items:
- 2026-01-03 — Semester admission competition + scholarships + Russia partnership
- 2025-07-13 — Minister Al-Halabi meeting
- 2025-07-03 — Dr. Tayseer Al-Masry presidency appointment
- 2025-03-02 — Minister Abdel Hafez meeting re independent branch
- 2025-02-17 — FAL25 registration opens + regional agents list

Each with `slug`, `title_ar/en`, `body_ar/en`, `published_at`, `is_published=true`.

## 4. Public pages — real content

Update translations (`src/i18n/ar.json`, `src/i18n/en.json`) and the corresponding routes to replace placeholder marketing copy with real PIU Syria content:

- `src/routes/about.tsx` — Vision, Mission (6 commitments), 7 University Goals, Accreditations block (ASIC/CHEA/INQAAHE/AAU + June 2021 dates).
- `src/routes/programs-info.tsx` — Replace generic program lists with the real 7 colleges + specialty counts and the degree-level breakdown (Diploma / Bachelor / Master Eng+Sci / Doctorate Eng+Sci / Honorary).
- `src/routes/admissions-info.tsx` — Replace steps with the real 3-step process ($100 fee), add age-based track table, add per-degree credit/duration requirements, add FA25/FAL25 cycle notes.
- `src/routes/contact.tsx` — Replace placeholders with the 5 real department contacts (General Mgmt, HR, Student Affairs, PR, Technical Support) with emails and phone numbers, plus Damascus address. Reconcile the HR/PR phone discrepancy by using the homepage values (authoritative).
- `src/routes/index.tsx` — Update hero/stats copy to reflect blended learning positioning and the three tracks; add a "Regional agents" section listing the 6 core agents (Hama, Homs ×2, Daraa, Damascus ×2) with phone/address; add News teaser cards linking to the 5 CMS posts.

Add a new public route `src/routes/faqs.tsx` — the 10 FAQ headers with the first (fees/registration) fully answered per source.

Add a new public route `src/routes/accreditations.tsx` — dedicated page for ASIC / CHEA / INQAAHE / AAU with award dates and value paragraph. Link from About + top nav.

Add these to `PublicShell` nav: About · Programs · Admissions · FAQs · Accreditations · News · Contact.

## 5. Technical notes

- All seed data goes through `supabase--insert` (data), not migrations (schema unchanged).
- Bilingual: every seeded row and every translation key populated for both `ar` and `en`.
- Phone numbers stored as strings, preserved with `+963...` format from Contact page (authoritative over homepage's `00963...` for tel: links, but display can keep either).
- Regional agents list: since there is no `agents` table, embed the 6-entry list as static translated content on `index.tsx` and `contact.tsx` — no schema change.
- News posts use `cms_pages` (existing table). No separate `news` table needed.

## What is intentionally out of scope

- Per-program course catalogs (would require per-college curriculum design not in source).
- Research Journal / Research Center / Useful Links pages (source shows them empty).
- Application form page — the existing `/auth` + admissions flow already covers this.
