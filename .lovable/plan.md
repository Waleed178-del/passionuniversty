# Faculty pages rebuilt to the supplied structure

Each college page (`/programs-info/<college>`) is rebuilt to follow the exact
section order in your diagram, and the colleges list page gets a matching entry
card. Nothing on the signed-in side changes.

## Page structure (per faculty)

1. **Faculty home (hero)** — faculty image with the university logo clearly
   placed, faculty name plus its English short code (CAI, MCT, DIS, EPS, IBA,
   HSS, THM), the faculty slogan, and a short intro paragraph.
2. **Sticky section bar** — jump links to every section below (Arabic-first, RTL).
3. **About the faculty** — vision and goals, learning outcomes, target audiences.
4. **Available degrees** — Bachelor's, Master's, Doctorate cards built from the
   live catalogue, so a degree only appears when programmes exist for it.
5. **Specializations** — each specialization from the catalogue with its short
   description, signature course themes, and professional/career outcomes.
6. **Faculty highlights** — admission conditions, specializations count,
   graduation projects, scientific research.
7. **Admission conditions** — full list, with the apply button.
8. **Teaching staff** — publishes from the content manager when staff data is
   entered; until then it shows a clear "list not published yet" state with a
   contact link instead of invented names.
9. **News** — the faculty's own news items, falling back to a link to the main
   news page when none are tagged to that faculty.
10. **FAQs** — expandable questions covering admission, study mode, transfer,
    and how to reach the faculty.

## Content rules

- Vision, goals, outcomes, audiences, graduation-project and research copy are
  written per faculty in Arabic and English, worded so no accreditation,
  ranking, employment-rate, or credit-transfer promise is made.
- Degree availability, specialization lists and counts come from the live
  catalogue — never hardcoded.
- No staff names, photos, or personal data are invented; that section stays
  empty-state until you supply real content.
- Existing content-manager overrides for these pages keep working (title,
  intro, extra blocks).

## Technical notes

- Rewrites `src/routes/programs-info.$programId.tsx` into section components
  under `src/components/public/faculty/` (hero, about, degrees, specializations,
  highlights, admission, staff, news, FAQs) with the existing public design
  tokens, scroll-reveal, light/dark theming and RTL handling.
- Live reads use the existing anonymous-readable `faculties` and `programs`
  tables; the non-public `courses` table is not queried, so signature courses
  stay authored content.
- Faculty news reads published `cms_pages` with slug `news-<college>-…`;
  staff content reads an optional `faculty-<college>-staff` CMS page.
- New Arabic/English keys under `piu.programs.details.<college>` and a shared
  `piu.faculty.*` block; both locale files stay in sync.
- Verified with typecheck, build, and Arabic/English screenshots on phone and
  desktop for each faculty page.
