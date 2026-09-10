# Public Site Overhaul — Brand Manual Implementation

Convert the whole public site (homepage + About, Programs, Admissions, News, Contact, Privacy, Terms, shared header/footer) from the current dark navy/gold look to the official white / Deep Royal Blue (#003366) / Academic Red (#CC0000) identity, and add the four interactive homepage features. Decisions already taken: whole public site in scope, keep Cairo + Roboto, generate a new hero image, hide social icons and the certificate button until real links are supplied.

## What stays as-is

- Cairo (Arabic/display) and Roboto (Latin) fonts; only sizes, weights and leading change.
- CMS override of the hero headline/subtitle and CMS blocks under the hero.
- Live counts of faculties/programmes (fallback text "7" / "69+").
- The signed-in app (dashboard, portal, admin) is untouched; only public pages change.
- All existing URLs; the `/accreditations` redirect keeps working.

## Phase 0 — Design tokens and primitives

- Add the manual's palette as tokens in `src/styles.css` (blue deep, academic red, grays #CCCCCC/#444444, surface #F8FAFC, data blues #003399/#0066CC/#3399FF, complements #FF6600/#FF3333, shadows sm/md/lg, container 1280px). Chart tokens already match the manual and stay.
- Retire the dark public palette: `navy` becomes the #003366 institutional blue, `gold` accent is replaced by academic red, `cream` becomes the #F8FAFC surface tint. Every public page reads these tokens, so this single change flips the base look before the section-by-section rework.
- Typography scale: H1 `clamp(2.5rem,5vw,3.75rem)/800/1.2`, H2 `clamp(1.75rem,3.5vw,2.5rem)/700/1.3`, H3 `1.25rem/600/1.4`, body 1–1.125rem at line-height 1.8 (Arabic), `tabular-nums` utility for IDs/phones/credits.
- Button variants `brand` (#003366 → #002244 hover with 1px lift → #001830 active), `brandRed` (#CC0000 → #AA0000) and `brandOutline` (2px #003366) added to the shared Button. Input focus ring (#003366 + 3px 15% halo) and invalid state (#CC0000 border + red helper text) applied to the shared Input.

## Phase 1 — Shared shell (header, sticky anchor, footer)

Header (`PublicShell.tsx`): one brand group only — crest in a padded safe-area container, title "جامعة باشن العالمية الأمريكية" (1.15rem bold blue), subtitle "فرع سورية والخليج | Syria & Gulf" (0.85rem gray). The duplicate "PIU / PIUSAD" stack and the second utility bar are removed. Navigation: الرئيسية | عن الجامعة | البرامج الأكاديمية | شروط القبول | الاعتمادات | الأخبار with a red underline-slide hover. Right side: language toggle, "بوابة الطالب" text link with user icon, solid blue "قدّم الآن". Mobile keeps the drawer with the same items.

Sticky action anchor: a slim bottom bar (mobile) / top bar (desktop) that appears after the hero scrolls out (IntersectionObserver), with a pulsing green beacon, "التسجيل متاح للفصل الحالي" and a "قدّم الآن" button. Respects `prefers-reduced-motion`.

Footer: #003366 background, four columns — identity + ASIC statement; quick links (عن الجامعة, البرامج الأكاديمية, التسجيل والقبول, الأخبار والفعاليات, المكتبة الرقمية); contact (info@piu-syr.education, +963 952 800 018 / 014, دمشق); social icons with red hover. Social icons render only when a URL is present in a new `src/lib/public-links.ts` config (all empty for now). Bottom strip with the 2026 copyright line, privacy and terms.

## Phase 2 — Homepage sections

1. Hero (60/40 on desktop, stacked on mobile): trust pill with green beacon "معتمدة دولياً من ASIC (المملكة المتحدة، 2021)", H1 "التعليم الجامعي الدولي بمعايير مرنة تواكب مستقبلك الأكاديمي", two-line value proposition, CTA pair (blue filled "قدّم طلبك الآن" with arrow, outline "استكشف المسارات الأكاديمية"). Left: newly generated photo of students in a hybrid lecture setting (eager, `fetchPriority=high`, fixed dimensions) with a glass card holding the ASIC seal text, June 2021, and a "عرض وثيقة الاعتماد" button that is hidden until a certificate URL is added to `public-links.ts`.
2. Metrics strip: white band with gray top/bottom borders, four metrics (7 كليات, 69+ برنامجاً, 50%–100% منح, ASIC UK). Live counts feed the first two.
3. Academic Pathway Navigator: tabs for الدبلوم التمهيدي / البكالوريوس / الماجستير / الدكتوراه using the existing `piu.programs.matrix` data (15h / 120h / 36–42h / research + PUHD). Each panel shows credits, duration, an animated credit meter (max 120), eligibility bullets, and two buttons linking to `/programs-info?level=…` and `/apply?level=…`.
4. "Find Your Pathway" wizard (3 steps): qualification → field of interest (four dual-tone icons) → recommendation (rules: no secondary → Preparatory Diploma with bridging; secondary → Bachelor's; technical institute → accelerated Bachelor's, 2 years; university degree → Master's/Doctorate). Final button opens `/apply?level=…&college=…`.
5. Scholarship estimator: score slider 60–100 plus three checkboxes; animated gauge in #003399 → #0066CC → #FF6600. Rules come from the published admissions text: 95%+ → 100%; otherwise 50% base; the "academic excellence" / "distinguished institute" / "financial need" flags widen the range toward 100% "subject to review". Fixed notice about the entrance exam and file review; CTA "حجز موعد امتحان القبول" goes to the Contact page (no booking system exists — noted, not invented).
6. Faculty bento grid: all seven colleges with specialisation counts from i18n; hover lift + blue border. "تصفّح البرامج والتخصصات" opens a slide-over drawer (from the inside edge in RTL) that loads that faculty's programmes live from the catalogue, grouped by degree level, with links to each programme page and to the filtered programmes list. Study plans and career paths are shown only where the programme record has them; nothing is fabricated.
7. News editorial grid: featured card (latest post, full-bleed image or brand pattern fallback) plus stacked secondary cards; blue titles, gray excerpts, normalised Arabic date badge, "اقرأ المزيد" with red chevron. Section hides when there are no posts (current behaviour).
8. Accreditation band restyled light; the old "PIU Difference", "Admissions cycle" and "Selected schools" sections are folded into the new modules so nothing is duplicated.

## Phase 3 — Other public pages, light theme pass

About, Programs (list + detail), Admissions, News, Contact, Privacy, Terms, plus `CmsBlocks`, `SiteSearchDialog`, `AssistantLauncher` and `PublicHero`: white canvas, blue headings, gray body, surface-tinted alternate sections, brand buttons. Content is unchanged; only presentation.

## Phase 4 — Iconography, accessibility, performance

- `DualToneIcon` wrapper (blue outline + red accent dot) used for all decorative icons on public pages; bullet/notification dots in red.
- Semantic landmarks: one `<header>`, `<nav>`, `<main>`, `<section aria-labelledby>`, `<article>` for cards, `<footer>`. Tabs, drawer, wizard and slider built on the existing accessible primitives (Tabs, Sheet, Slider, RadioGroup) with keyboard and screen-reader labels in both languages.
- CLS: explicit width/height on every image and reserved heights for live-data slots; LCP image preloaded.
- Contrast check of every text/background pair (all body text ≥ 4.5:1).
- Head metadata refreshed per page; e2e public tests updated to the new headings and navigation labels.

## Technical details

- Files: `src/styles.css`, `src/components/ui/button.tsx`, `src/components/ui/input.tsx`, `src/components/public/PublicShell.tsx`, new `src/components/public/{StickyApplyBar,HeroSection,MetricsStrip,PathwayNavigator,PathwayWizard,ScholarshipEstimator,FacultyGrid,FacultyDrawer,NewsEditorialGrid,DualToneIcon}.tsx`, new `src/lib/public-links.ts`, new `src/lib/pathway-rules.ts` (wizard + scholarship rules, unit-tested), `src/lib/public-nav.ts`, `src/routes/index.tsx`, the public route files listed in Phase 3, `src/i18n/ar.json` + `en.json` (new `landing.*`, `footer.*`, `wizard.*`, `scholarship.*` keys — Arabic primary, English parity).
- `/apply` gains `validateSearch` for `level` and `college` (same allow-lists as `/programs-info`); `PublicApplicationForm` pre-filters its programme picker by the matching faculty and pre-selects the degree level. Only presentational prefill — no change to the admissions pipeline.
- Faculty drawer query: `programs` joined to `faculties` (both anon-readable already), keyed by the college slug ↔ faculty mapping via `COLLEGE_NAMES_EN`; cached 5 minutes.
- Below-fold modules (wizard, estimator, drawer, news grid) are lazy-loaded per the existing performance plan; hero, header and metrics stay eager.
- Hero image generated once into `src/assets/hero-hybrid-learning.jpg` and served through the existing image pipeline (webp, width variants); the old building photo is removed from the homepage.
- No database or policy changes are needed.

## Needs from you (not blocking)

- Social media URLs and the ASIC certificate file — drop them into `src/lib/public-links.ts` (or send them to me) and the icons/button appear automatically.
- Confirm the scholarship estimator wording if the published 95% / 50% rules have changed.
