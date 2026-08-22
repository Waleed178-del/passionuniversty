# QA Report Remediation — Phased Fix Plan

Closes the 23 open items from the PIU QA Testing Report (online payments excluded). Ordered cheapest-and-safest first; each phase ships and verifies independently.

## Phase A — Copy & trust quick wins (items 4, 12, 16, 1a)

1. **Misleading banner copy (4):** Replace "Browse freely — no account required" in `src/i18n/en.json` / `ar.json` with accurate copy ("Explore programs and admissions — apply online") everywhere it renders (top bar + footer).
2. **Contact out of navbar (12):** Remove `{ to: "/contact" }` from `PUBLIC_PRIMARY_NAV` in `src/lib/public-nav.ts`; Contact stays in the footer sitemap (route itself unchanged).
3. **News prominence (16):** Move News up in `PUBLIC_PRIMARY_NAV` order (after Programs).
4. **Dead-end empty states (1a):** Extend the shared `EmptyState` with an optional action prop; everywhere `documents.noStudentRecord` renders (dashboard widget `widgets.tsx:60`, fees, curriculum, documents, enrollments, attendance), add a CTA — "Contact the registrar" (mailto/request) and "Back to dashboard" — instead of bare text.

## Phase B — Authenticated shell & navigation (items 1b, 1c, 2, 15, 23)

5. **No way back to public site (1b):** Add a "University website" (Home icon, links to `/`) entry at the bottom of `AppSidebar`.
6. **Mobile sidebar streamlining (1c, 15a):** Collapse secondary sidebar groups behind a "More" section on small viewports; hide role badge/metadata clutter on mobile.
7. **"New Request" double-step (15b):** Make the Requests page primary action open the request-type chooser directly (single step), preselecting the type from context where possible.
8. **Auth gating lag (2):** Extend the existing auth-skeleton pattern to all gated pages so protected chrome never flashes before auth resolves; audit every `_authenticated` route for a pending state.
9. **Back-button after auth redirect (23):** Store intended destination on redirect to `/auth`, navigate with `replace: true` after sign-in so Back never lands on the login page.

## Phase C — Public site structure (items 13, 11, 3, 18)

10. **Program detail pages (13):** New public route `src/routes/programs-info.$programId.tsx` — hero, curriculum outline, duration/fees summary, admission requirements, CTA to `/apply`. Program cards on `/programs-info` and the landing page link to it. Data sourced from the existing programs content (fallback copy in i18n, CMS-overridable like the landing hero).
11. **IA consolidation (11):** Merge Accreditations and FAQs into the About page as anchored sections; keep `/accreditations` and `/faqs` as redirect routes to `/about#accreditations` / `/about#faqs`. Update `PUBLIC_PRIMARY_NAV` and footer groups accordingly. (Admissions stays its own page — it carries the apply funnel.)
12. **Academic tracks table on mobile (3):** Verify with Playwright at 375px; convert the programs table to stacked cards below the `md` breakpoint (same pattern used for the roster tables).
13. **Footer restructure (18):** Compact footer — slimmer sitemap, correct contact data, reduced vertical bulk on mobile.

## Phase D — Visual & responsive polish (items 5, 6, 14, 7, 17)

14. **Hero overflow (5):** Bound the landing hero to the viewport (`lg:min-h-[min(620px,calc(100dvh-4rem))]` style fix), verify no clipping at 950x590 and common desktop sizes.
15. **"Why Choose Passion" imagery (6):** Replace the flagged AI imagery with on-brand generated or abstract visuals.
16. **Card/widget redesign (14):** Restyle program cards, Achievements section, and Scholarships widget to the established design tokens; remove the red palette clash.
17. **Calendar dark mode (7):** Audit calendar rendering under dark theme; fix token contrast or, if unfixable cleanly, hide the theme toggle on that screen per the report's advice.
18. **Calendar mobile (17):** Mobile-specific calendar layout (list/agenda view below `md`).

## Phase E — Functional & accessibility hardening (items 8, 9, 19–22)

19. **Document upload failure (8):** Reproduce the `/documents` upload failure with Playwright against the live preview, fix root cause (bucket policy / path / MIME), add a regression test.
20. **Form validation unification (9):** Migrate the highest-traffic public forms (`/apply`, `/contact`, requests) to `react-hook-form` + Zod resolvers with inline, translated error messages. (Full portal-wide migration stays deferred — noted as follow-up.)
21. **Responsive sweep (19):** Playwright pass at 320 / 375 / 768 / 1024 / 1440px over the public pages and dashboard; fix overflows found.
22. **Hover & focus states (20):** Audit desktop hover states on nav, cards, buttons, tables; add missing transitions consistently via tokens.
23. **Keyboard nav + contrast (21):** Tab-order and focus-ring audit on public pages and the shell; fix any WCAG AA contrast failures in the token set.
24. **Deep links (22):** Verify shared/bookmarked URLs (program detail, news item, authenticated routes post-login) render correctly cold.

## Out of scope / deferred

- **Item 10 (visual identity redesign — logo, hero art direction):** needs a design-direction decision; will be proposed separately once Phase D lands.
- **Online payments:** excluded per instruction.
- **Full portal-wide react-hook-form migration** beyond the three forms in Phase E.

## Technical notes

- i18n: every copy change lands in both `en.json` and `ar.json`; RTL verified for new/changed layouts (logical properties only, per existing convention).
- Redirects for merged pages use TanStack Router `redirect()` in the old route files — no dead URLs, no SEO loss; head metadata consolidated on the About page.
- Program detail route gets its own `head()` (unique title/description/og tags) per the metadata rule.
- New components follow the semantic design-token rule — no hardcoded colors.
- Verification per phase: `lovable-exec test` suite (currently 356 passing) plus Playwright screenshots for visual items; build-errors.log checked clean before closing each phase.

## Suggested execution order

A → B → C → D → E, one phase per turn, verified before moving on. Phases A+B are small and could be combined into a single turn if you want faster progress.
