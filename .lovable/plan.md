# Enterprise UI/UX Hardening — De-Genericization Pass

## Audit verdict (what the codebase actually contains)

| Checklist item | Reality in this codebase |
|---|---|
| Radial orbs / liquid glass | None. Only 3 gradients, all functional image overlays; 1 `backdrop-blur` on the app header |
| Hardcoded colors | **190+ raw hex literals** across 11 files (`#0b1226` navy, `#c9a84c` gold, `#f6f4ef` cream) bypassing the token system — the biggest real problem |
| Random pill radii | **~35 `rounded-full`** on buttons, icon chips, cards on public pages |
| Inter/Geist/Space Grotesk | Not used. Cairo + Roboto is the official brand pairing — kept |
| "It's not X, it's Y" / emojis | None found. Decorative em-dash headlines exist in ~10 i18n strings |
| Bento grids / terminals / pricing / fake testimonials | None exist |
| Repetitive 4-up card rows | Two on the landing page (Difference, ProgramTier) |
| Hover animations on static elements | Lift + scale + shadow combos on cards (they are links, but the effect stack is excessive) |
| Skeleton loaders | `DataState`/`ListSkeleton` exist, but **~33 routes/components with loading states never use them** |
| Privacy / Terms pages | **Do not exist** — no routes, no footer links |

## Work plan

### Phase 1 — Token unification (elevation & color)
- Add semantic tokens to `src/styles.css`: `--navy` (#0b1226), `--navy-deep` (#070d1c), `--navy-panel` (#101a36), `--gold` (#c9a84c), `--gold-bright` (#d8b862), `--cream` (#f6f4ef), mapped through `@theme inline` as `bg-navy`, `text-gold`, `bg-cream`, etc.
- Replace all ~190 hardcoded hex utilities in: `index.tsx`, `about.tsx`, `programs-info.index.tsx`, `programs-info.$programId.tsx`, `admissions-info.tsx`, `contact.tsx`, `news.tsx`, `CmsBlocks.tsx`, `PublicShell.tsx`, `NewsStrip.tsx`, `AccountMenu.tsx`.
- Keep the blue/red app-side semantic tokens untouched. The navy/gold/cream public palette is the established brand surface — it gets codified, not replaced.
- Remove `backdrop-blur` glass on `AppHeader` → solid `bg-background`.

### Phase 2 — Radius & elevation discipline
- Buttons and icon chips: `rounded-full` → `rounded-lg` (8px scale) across public pages and shell.
- Keep circular shape only where semantically round: avatars and the logo medallion.
- Card radii normalized to `rounded-xl` (12px) on marketing cards, `rounded-lg` inside the app.
- Strip the hover effect stack on cards (`hover:-translate-y-1`, `hover:shadow-lg`, `group-hover:scale-105` on images) → single restrained feedback: border emphasis + link underline on interactive cards only.

### Phase 3 — Copy & typography pass
- Rewrite ~10 decorative em-dash headline formulas in `en.json`/`ar.json` into direct specification-led statements (e.g. "Blended global education — international academic standards" → concrete claim). Preserve legitimate numeric ranges (2–4 years, 50–100%) and Arabic punctuation conventions.
- No font change: Cairo/Roboto is the university's documented visual identity, not a default. No emojis exist in copy.

### Phase 4 — Landing layout restructure
- "PIU Difference" 4-up row → asymmetric editorial section: one lead feature (2/3 width) + three stacked secondary items, same content and links.
- "Discover your path" 4-up row → numbered admissions-pathway band (steps 01–04) reflecting the actual credential progression, same content and links.
- Schools, stats band, accreditation, news strip: keep structure (already content-first), restyle onto new tokens.

### Phase 5 — Skeleton loader coverage
- Wire the existing `DataState`/`ListSkeleton`/`CardSkeleton` into the ~33 surfaces that currently render loading states without skeletons: news, faculties, exams, enrollments, documents, notifications, messaging, admissions, courses, settings, cms, learning, administration, analytics, assignments, knowledge-base, programs, reports, teachers, plus intake/fees/admin components.
- Add a `TableSkeleton` and `DetailSkeleton` variant to `DataState.tsx` where list/card shapes don't fit.

### Phase 6 — Legal pages & footer
- New routes `/privacy` and `/terms`: full bilingual (ar/en) content covering data collection (national ID registry, admissions documents), GDPR-style rights already implemented (export/erasure), academic records retention, and terms of enrollment. Rendered inside `PublicShell` with route `head()` metadata.
- Add a Legal column to the `PublicFooter` linking both pages; extend `en.json`/`ar.json`.

### Phase 7 — Contrast & verification
- WCAG pass: raise `white/60–70` body text on navy to `/80` where below AAA; verify gold-on-navy (already ~7:1) and gold-on-white usages (replace failing ones with navy text).
- Full-suite verification: build clean, 377+ tests passing, Playwright sweep of public pages in both ar/en and mobile/desktop viewports.

## Guardrails
- No functional, routing, or data-logic changes — presentation layer only (except the two new legal routes).
- Brand palette is codified, not redesigned; no purple/indigo defaults introduced.
- RTL/LTR parity maintained on every touched layout; Arabic-Indic numeral formatting preserved.
- CMS-driven hero overrides keep working unchanged.

## Technical details
- Tokens go in `src/styles.css` under `:root` + `@theme inline` (Tailwind v4 pattern); no `tailwind.config.js`.
- Estimated touch: ~45 files, dominated by mechanical hex→token and radius substitutions.
