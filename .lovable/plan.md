# PIU Public Site Overhaul — v1.0

Presentation and routing only. No database, security-rule, or server changes. Arabic strings are copied verbatim from the brief; nothing academic or financial is invented.

## Phase 0 — Audit findings (already done, read-only)

**Public routes today:** `/`, `/about`, `/programs-info` (+ `/programs-info/$programId` college pages), `/admissions-info`, `/accreditations`, `/news`, `/faqs`, `/contact`, `/library-info`, `/apply`, `/auth`, `/privacy`, `/terms`, sitemap. All render.

**Header:** `src/components/public/PublicShell.tsx` renders a flat link list from `src/lib/public-nav.ts` (`PUBLIC_PRIMARY_NAV`). There is no dropdown support yet — one must be added (shadcn navigation-menu is already installed, so no new dependency).

**Homepage order today** (`src/routes/index.tsx`): Hero → Metrics strip → CMS blocks → "ما يميز الجامعة"-style pillars (4 cards) → Pathway navigator → Pathway wizard → Scholarship explainer → Faculty grid → News strip → Accreditation band.

**Degree pages:** none exist. There is no بكالوريوس/ماجستير/دكتوراه/دبلوم page, so nothing will be duplicated.

**Admission page:** `/admissions-info`, title "شروط القبول" (`piu.admissions.title`). It contains the 3 steps, an age/duration table, and a cycle card. **There is no روزنامة/calendar component on it** — this contradicts the brief (see Contradictions).

**College pages:** 7 colleges, route `/programs-info/$programId`. The admission requirement bullets are a *single shared list* at `piu.faculties.detail.requirements` in `src/i18n/ar.json` / `en.json`, reused by every college. So Phase 5 is one edit, not seven — and per-college specialty conditions do not exist yet as data.

**Content storage:** marketing copy lives in `src/i18n/{ar,en}.json`, with optional CMS overrides per page. There is no `src/content/` module yet.

**Token hygiene:** 0 raw hex values and 0 physical `left/right` classes on the public surface (one `text-left`-family hit, to be checked). Brand colours already exist as tokens (`--brand` = #003366, `--crimson` = #CC0000) in `src/styles.css`; the five brand tokens will be completed and mapped rather than redefined.

## Contradictions to resolve before Phase 4 (need your answer)

1. **The روزنامة (calendar) the brief says to "keep exactly as it is" does not exist on the admission page.** Options: build it new (needs approved dates), or drop it from scope.
2. **Two university names are live in code**: `جامعة باشن الدولية`, while brief content sheets say `جامعة باشن العالمية الأمريكية فرع سوريا والخليج`. The name is frozen in `src/lib/institution.ts` and only changes on written confirmation.
3. **Existing admission copy conflicts with the new content**: the current page states a 60% competency-exam pass mark and age-based Bachelor durations; the new sheets say 3 years and an entrance exam without a stated cut-off. Which wins?
4. Existing scholarship gating (`SCHOLARSHIP_POLICY.approved`) stays in force on the new `/scholarships` page until you approve the text.

## Phase 1 — IA and header

- Extend `src/lib/public-nav.ts` with a nested-item type; add `الدرجات العلمية` dropdown (diploma, bachelor, master, phd) and `المنح` under study links.
- Desktop dropdown via shadcn navigation-menu (keyboard + RTL); mobile drawer renders the group as an expandable section.
- Rename `شروط القبول` → `سياسة القبول`, new route `/admission-policy`, with `/admissions-info` kept as a permanent redirect route.
- Create shells for `/degrees`, `/degrees/preparatory-diploma`, `/degrees/bachelor`, `/degrees/master`, `/degrees/master/academic`, `/degrees/master/professional`, `/degrees/phd`, `/scholarships`; add them to the sitemap.

## Phase 2 — Homepage rebuild

- Hero: larger, sharper logo lockup (raster capped at native size), new tagline `تعلم أينما كنت بجودة أكاديمية تواكب مستقبلك` with the second variant kept in the content file, animated entrance + travelling accent (disabled under reduced motion), welcome sentence moved into the hero composition, current photo replaced by a branded blue gradient/pattern placeholder (TODO_ASSET).
- Stats strip: `مدمج` first, then `٧ كليات`, then existing figures; remove the empty gap after the strip.
- New section 3 `ثقة أكاديمية تتجاوز الحدود`: heading, TODO_CONTENT paragraph, icon points, low-opacity world-map treatment in brand blue over white with AA contrast, plus an accreditation-logo rail with labelled placeholder slots (count reported).
- Section 4 `ما يميز الجامعة`: exactly the five listed cards in order; card 2 is a single `Link` wrapping the whole card to `/admission-policy`; missing lines as TODO_CONTENT.
- Everything below stays as-is.

## Phase 3 — Degrees section

- New typed content module `src/content/degrees.ar.ts` matching the `DegreeContent` shape in the brief; all Arabic copy and digits verbatim.
- One `DegreePage` template: header band with logo/name, headline, intro, sticky quick-facts card (inline-start pinned on desktop, full-width card on mobile), audience icon list, requirements, documents (+ highlighted `طلاب استكمال الدراسة والمعادلة` note), fees as a financial card with emphasised total, CTA row (قدّم الآن blue / تواصل معنا red).
- Diploma page adds the "university-wide, not tied to a college" clarification block; Bachelor renders the دبلوم مهني ← معهد متوسط ← البكالوريوس progression as an RTL-correct stepper.
- `/degrees/master` is a fork with two equally weighted cards; `/degrees/master/professional` and `/degrees/phd` render the template with TODO_CONTENT and a polite "content coming" state.
- `/degrees` overview shows the four paths with the diploma as a visually distinct entry bridge plus the college/diploma structural note.

## Phase 4 — Admission policy, documents, scholarships

- `/admission-policy`: title `سياسة القبول`, prominent fairness/entrance-exam lead block, existing steps retained, `الوثائق المطلوبة` section plus the separately styled equivalency sub-block.
- Documents list becomes one shared module (`src/content/documents.ar.ts`) imported by degree pages and the policy page — strings defined once.
- `/scholarships`: page shell with TODO_CONTENT body and a conditional announcement banner that renders nothing when empty; linked from the homepage card area and the policy page.
- Calendar handling depends on your answer to contradiction 1.

## Phase 5 — College page cleanup

- Remove general document/photo bullets from the shared `piu.faculties.detail.requirements` list (ID/passport/photo, certified certificate copy), keep only specialty-relevant conditions, and add one link line to `/admission-policy`.
- Verify each college page lists بكالوريوس/ماجستير/دكتوراه and that الدبلوم التمهيدي appears on none; report per-college before/after bullets.

## Working rules

One phase per response, stopping for approval. Each report lists files changed, deliberate non-changes, content/asset gaps, acceptance checks (RTL at 360/768/1280/1920, no nested links, tokens only, no 404s, keyboard dropdown, AA contrast, reduced motion), and risks. No new dependencies. No backend files in any diff.
