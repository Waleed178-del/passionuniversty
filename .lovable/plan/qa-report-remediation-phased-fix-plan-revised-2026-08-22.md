# QA Report Remediation — Phased Fix Plan (revised)

**Revision notes:**

- Intro now says 22 items closed + item 10 deferred, matching what's actually below (not "closes 23").
- Phase C reordered internally: the three small fixes ship before the larger program-detail-page build.
- Item 21 split: token-level WCAG AA contrast moves into Phase D as **21a** (alongside the other token work); tab-order/focus-ring audit stays in Phase E as **21b**. Avoids auditing contrast twice, and stops all accessibility work from landing only in the last phase.
- Calendar dark-mode fallback corrected: force the light/legible variant regardless of global theme, not just hide the local toggle.
- Item 6's imagery direction made explicit and flagged as provisional against item 10.
- Regression-test callouts added to Phase B's auth-gating and redirect fixes, matching item 19's existing treatment.
- Item 22 (deep links) now explicitly covers the new `/accreditations` / `/faqs` redirects from item 11.
- "No SEO loss" softened to reflect what a redirect actually guarantees.

Addresses 22 of the 23 open items from the PIU QA Testing Report (online payments excluded); item 10 (visual identity redesign) is explicitly deferred — see Out of scope. Ordered cheapest-and-safest first within and across phases; each phase ships and verifies independently.

## Progress log

- **Phase A — DONE (2026-08-22):** items 1–4 shipped (banner copy, nav contact removal + News reorder, `NoStudentRecordState` with registrar/dashboard CTAs). Verified: tests + Playwright.
- **Phase B — DONE (2026-08-22):** items 5–9 shipped ("University website" sidebar entry, mobile sidebar collapse toggle, `/requests?new=<type>` single-step composer, `src/lib/auth-gate.test.ts` gating audit, redirect param preserved + `replace` navigation). 377 tests green.
- **Phase C — DONE (2026-08-22):** items 10–13 shipped (About merge with `#accreditations`/`#faqs` anchors + JSON-LD, redirect routes, mobile table verified, compact footer with real contact data, `/programs-info/$programId` detail pages with per-college i18n + head()). Follow-up fix: adding the detail route promoted `/programs-info` to a parent — page body moved to `programs-info.index.tsx`, layout now returns `<Outlet />`. Footer SSR i18n stale-key mismatch resolved by dev-server restart. Playwright-verified at 375px and desktop.
- **Phase D — DONE (2026-08-22)**: hero bounded to viewport, Difference images replaced with brand geometry, decorative red purged, gold-on-white contrast fixed, dark-mode accent/destructive tokens AA-passing, calendar agenda view on mobile.
- **Phase E — DONE (2026-08-22)**: item 8 (document upload) verified working end-to-end (txt/pdf/png upload + signed-URL open) and locked in with an e2e regression test in `e2e/journeys.spec.ts`; item 9: `/contact` migrated to react-hook-form + Zod (`src/schemas/contact.ts`), requests/apply already conformant; item 19: zero horizontal overflow at 320–1440px across all public pages + dashboard/calendar/students; item 20: CTA hover verified (gold CTA lightens on hover; text-only links use underline, accepted); item 21b: tab order logical, shadcn components render focus rings, native-link default outlines retained; item 22: all deep links render — fixed a real crash on `/fees` (`p.receipts` one-to-one relation returned as object, not array — normalized in `receiptsOf` and the bulk-download list).

## Phase A — Copy & trust quick wins (items 4, 12, 16, 1a)

1. **Misleading banner copy (4):** Replace "Browse freely — no account required" in `src/i18n/en.json` / `ar.json` with accurate copy ("Explore programs and admissions — apply online") everywhere it renders (top bar + footer).
2. **Contact out of navbar (12):** Remove `{ to: "/contact" }` from `PUBLIC_PRIMARY_NAV` in `src/lib/public-nav.ts`; Contact stays in the footer sitemap (route itself unchanged).
3. **News prominence (16):** Move News up in `PUBLIC_PRIMARY_NAV` order (after Programs).
4. **Dead-end empty states (1a):** Extend the shared `EmptyState` with an optional action prop; everywhere `documents.noStudentRecord` renders (dashboard widget `widgets.tsx:60`, fees, curriculum, documents, enrollments, attendance), add a CTA — "Contact the registrar" (mailto/request) and "Back to dashboard" — instead of bare text.

## Phase B — Authenticated shell & navigation (items 1b, 1c, 2, 15, 23)

5. **No way back to public site (1b):** Add a "University website" (Home icon, links to `/`) entry at the bottom of `AppSidebar`.
6. **Mobile sidebar streamlining (1c, 15a):** Collapse secondary sidebar groups behind a "More" section on small viewports; hide role badge/metadata clutter on mobile.
7. **"New Request" double-step (15b):** Make the Requests page primary action open the request-type chooser directly (single step), preselecting the type from context where possible.
8. **Auth gating lag (2):** Extend the existing auth-skeleton pattern to all gated pages so protected chrome never flashes before auth resolves; audit every `_authenticated` route for a pending state. Add a regression test asserting no protected content renders before auth resolves, on a representative gated route.
9. **Back-button after auth redirect (23):** Store intended destination on redirect to `/auth`, navigate with `replace: true` after sign-in so Back never lands on the login page. Add a regression test covering the redirect → sign-in → Back sequence.

## Phase C — Public site structure (items 11, 3, 18, 13)

Reordered within the phase: the three small, well-scoped fixes ship and verify first; the new program detail page — the largest build in this phase — goes last so it doesn't gate the smaller wins.

10. **IA consolidation (11):** Merge Accreditations and FAQs into the About page as anchored sections; keep `/accreditations` and `/faqs` as redirect routes to `/about#accreditations` / `/about#faqs`. Update `PUBLIC_PRIMARY_NAV` and footer groups accordingly. (Admissions stays its own page — it carries the apply funnel.)
11. **Academic tracks table on mobile (3):** Verify with Playwright at 375px; convert the programs table to stacked cards below the `md` breakpoint (same pattern used for the roster tables).
12. **Footer restructure (18):** Compact footer — slimmer sitemap, correct contact data, reduced vertical bulk on mobile.
13. **Program detail pages (13):** New public route `src/routes/programs-info.$programId.tsx` — hero, curriculum outline, duration/fees summary, admission requirements, CTA to `/apply`. Program cards on `/programs-info` and the landing page link to it. Data sourced from the existing programs content (fallback copy in i18n, CMS-overridable like the landing hero).

## Phase D — Visual & responsive polish (items 5, 6, 14, 7, 21a, 17)

14. **Hero overflow (5):** Bound the landing hero to the viewport (`lg:min-h-[min(620px,calc(100dvh-4rem))]` style fix), verify no clipping at 950x590 and common desktop sizes.
15. **"Why Choose Passion" imagery (6):** Replace the flagged imagery with abstract/geometric brand-pattern visuals rather than another round of photorealistic AI generation — the photorealistic style was the original complaint, so repeating it risks the same critique. Treat the direction as provisional pending item 10's identity redesign; keep the investment light so it isn't wasted work once that lands.
16. **Card/widget redesign (14):** Restyle program cards, Achievements section, and Scholarships widget to the established design tokens; remove the red palette clash.
17. **Calendar dark mode (7):** Audit calendar rendering under dark theme; fix token contrast where possible. Where it can't be cleanly fixed, force the calendar to render in its light/legible variant regardless of the app-wide theme setting — hiding the theme toggle on that screen alone doesn't help a user who arrives already in dark mode from elsewhere, since global theme state isn't scoped to one page.
18. **Token-wide WCAG AA contrast audit (21a):** Fix WCAG AA contrast failures across the design-token set. Grouped here with items 7 and 14 since all three touch the same tokens — one audit instead of two, and contrast fixes no longer depend on reaching Phase E.
19. **Calendar mobile (17):** Mobile-specific calendar layout (list/agenda view below `md`).

## Phase E — Functional & accessibility hardening (items 8, 9, 19, 20, 21b, 22)

20. **Document upload failure (8):** Reproduce the `/documents` upload failure with Playwright against the live preview, fix root cause (bucket policy / path / MIME), add a regression test.
21. **Form validation unification (9):** Migrate the highest-traffic public forms (`/apply`, `/contact`, requests) to `react-hook-form` + Zod resolvers with inline, translated error messages. (Full portal-wide migration stays deferred — noted as follow-up.)
22. **Responsive sweep (19):** Playwright pass at 320 / 375 / 768 / 1024 / 1440px over the public pages and dashboard; fix overflows found.
23. **Hover & focus states (20):** Audit desktop hover states on nav, cards, buttons, tables; add missing transitions consistently via tokens.
24. **Keyboard nav (21b):** Tab-order and focus-ring audit on public pages and the shell. (Token-level contrast is handled earlier, in Phase D as item 21a.)
25. **Deep links (22):** Verify shared/bookmarked URLs render correctly cold — program detail (item 13), news item, authenticated routes post-login, and the two new `/accreditations` / `/faqs` redirects from item 11, including that each lands on the right anchor and not just that the redirect fires.

## Out of scope / deferred

- **Item 10 (visual identity redesign — logo, hero art direction):** needs a design-direction decision; will be proposed separately once Phase D lands. Item 6's imagery choice above is provisional against this.
- **Online payments:** excluded per instruction.
- **Full portal-wide react-hook-form migration** beyond the three forms in Phase E.

## Technical notes

- i18n: every copy change lands in both `en.json` and `ar.json`; RTL verified for new/changed layouts (logical properties only, per existing convention).
- Redirects for merged pages use TanStack Router `redirect()` in the old route files — no dead URLs, link equity preserved. This isn't a zero-loss guarantee: anchor sections don't carry an independent title/meta-description the way standalone pages did, so `/accreditations` and `/faqs` may surface slightly less precisely in search than before. Head metadata consolidated on the About page.
- Program detail route gets its own `head()` (unique title/description/og tags) per the metadata rule.
- New components follow the semantic design-token rule — no hardcoded colors.
- Verification per phase: `lovable-exec test` suite (currently 356 passing, growing with the regression tests added above) plus Playwright screenshots for visual items; build-errors.log checked clean before closing each phase.

## Suggested execution order

A → B → C → D → E, one phase per turn, verified before moving on. Phase A is uniformly small. Phase B's size depends mostly on item 2's full-route audit — unknown until you count the `_authenticated` routes — so treat "combine A+B into one turn" as provisional on that audit being quick, not assumed.

If timeline pressure means stopping before Phase E, keyboard-nav/focus-ring work (21b) is what's left outstanding — WCAG AA contrast itself now ships in Phase D (21a), specifically so the compliance-relevant piece doesn't depend on reaching the last phase.
## Phase D progress log (2026-08-22)
- Item 5 hero overflow: `lg:min-h-[min(620px,calc(100dvh-4.5rem))]` — verified 0px overflow at 950x590 and 1440x590.
- Item 6 imagery: replaced photorealistic Difference card images with 4 abstract geometric brand patterns (navy/gold).
- Item 14 red clash: removed all decorative `#CC0000` from components (eyebrow, hovers, CTAs, bullets, mission icon, counts, check icons) → navy #003366 / gold #c9a84c. Scholarship card now gold bg + navy text. `rg '#CC0000' src` clean.
- Item 7 dark mode: `--accent` now neutral navy (oklch 0.27 0.03 260); `--destructive-foreground` dark-on-red (4.85:1); exam badge solid destructive.
- Item 21a contrast audit: computed WCAG ratios for all token pairs — all pass AA (report in /tmp/browser/contrast). Fixed gold-on-white links/icons → royal blue.
- Item 17 calendar mobile: month grid hidden below md, replaced with agenda list of event days.
- 377 tests passing; no console errors.
