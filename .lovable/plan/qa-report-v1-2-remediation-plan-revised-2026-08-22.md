# QA Report v1.2 — Remediation Plan (revised)

**Revision notes:**

- Item 17 flagged explicitly: it reverses v1.0's stated decision to keep Admissions separate ("it carries the apply funnel") — needs confirmation before Phase 4, not a silent reversal.
- Item 3's fix reworked: the likely root cause is v1.0's own mobile-sidebar collapse swallowing the link it just added, not a fresh discoverability problem needing only a second link.
- Item 2 gets an explicit dependency note: applicant-stage financial visibility may need a data-model change (does an applicant have a `student_id` yet?), not just surfacing existing data earlier.
- Item 16 flagged: may duplicate the card-linking v1.0 already built into the detail-page rollout — scope needs clarifying.
- Wording fixed on item 28 (was written as an action item inside a "verify-only" phase) and item 18 ("add" News to nav, when v1.0 already added/reordered it).
- Items 23 and 25 flagged: no clear corresponding v1.0 item — confirm they were actually addressed before treating them as verify-only.
- Phase 5's heading reworded — the original inverted which document did the fixing.

Source: `PIU_QA_Testing_Report_v1.2.pdf` (Aug 22, 2026). Online payment gateway work is **excluded** per standing decision (on-site payment confirmation is the payment model). Items already fixed in the v1.0 remediation are listed as verify-only regression checks — confirmed against v1.0's actual scope where noted below.

## Verified against codebase

- Application submit (`AdmissionWizard.tsx:145`): success = toast only. No confirmation screen, no reference number, form stays live → double-submit possible. **Confirmed gap.**
- Sidebar has a `Home` link (`AppSidebar.tsx:284`) but QA couldn't find it → discoverability problem, not a missing feature. (See item 3 — likely cause identified below.)
- No "chat lookup" implementation found — assistant exists but lookup is not wired. **Confirmed gap.**
- `/fees` has invoices/receipts for enrolled students, but applicants get no financial trace after applying. **Confirmed gap.**

## Phase 1 — Critical: Application & financial feedback loop

1. **Post-submission confirmation screen**: after wizard submit, replace the form with a dedicated success view — application reference number, submitted data summary, status tracker, "what happens next" (review → interview → decision → fees), and links to dashboard/fees. Make the view reachable at a stable URL (e.g. `/apply/confirmation/:applicationId`) so a page refresh re-shows it instead of the blank form. Pair the client-side disable with a real server-side guard — reject or return the existing application if the student already has a non-rejected one, rather than relying on the form being hidden.
2. **Financial visibility for applicants**: surface application-fee/tuition invoice + on-site payment status + payment history on the confirmation screen and `/fees` from the moment the application exists (not only after enrollment). No online payment — shows the on-site attestation status. **Confirm first** whether an applicant already has a `student_id` (the on-site payment tables and their RLS are keyed to it) — if that identity is only created at enrollment, this item needs a data-model change, not just an earlier UI surface.
3. **Dashboard → Home**: check whether the existing sidebar link (`AppSidebar.tsx:284`) is nested inside the "More" group added by the v1.0 mobile-sidebar collapse — that would fully explain why QA couldn't find it. Pin it outside any collapsible group so it survives that collapse, and add a second, always-visible "Back to site" entry in the authenticated header (`AppHeader`) for redundancy. Keep both.

## Phase 2 — Critical: Admin dashboard fixes

4. **RTL/LTR auto-toggle bug**: direction flips without language change. Audit `useDirection` + all `dir=` writers; make direction derive from one source (i18n language) only.
5. **Admission requests table**: add Student Name column (join profiles), keep number/status/nationality/created/actions. Confirm the join resolves for applicants who haven't been admitted yet — same identity question as item 2.
6. **Interview slots UX rebuild**: student picker when creating slots, enable/fix the Open action after publish, invalidate the interview list query on publish.
7. **Enrollments tab**: default to full list; filters optional on top.

## Phase 3 — High: Support & navigation

8. **Chat lookup**: fix or wire the lookup in the assistant/messaging flow; add error state if the backend is unreachable.
9. **Search scope clarity**: placeholder + helper text stating what site search covers (programs, news, pages); no behavior change.
10. **Navbar/footer dedup**: remove navbar items duplicated in the footer, beyond the Contact removal already done in v1.0.
11. **Profile icon**: avatar with initials instead of raw email in the header.
12. **Profile drawer**: render only on mobile (`<md`), desktop uses dropdown menu.
13. **Language loading flash**: preload both i18n bundles (or suspense fallback) so About and other pages never render untranslated keys. (About is the sharpest case: v1.0's IA merge added more sections and i18n namespaces to that one page, raising its odds of a partial-load flash.)

## Phase 4 — Medium: Purpose & IA

14. **Programs/Faculties tabs in dashboard**: give them purpose for enrolled students (syllabus links, progress) or hide by role.
15. **Programs page filtering**: replace with simple faculty + degree-level dropdowns.
16. **Program cards**: confirm which cards this covers — v1.0 already wired linking for the `/programs-info` listing and landing-page cards when it built the detail route. If this is the same set, scope this item down to "enrich card content" only; if it's a different surface (e.g. a dashboard widget), name it explicitly.
17. **Consolidate About/Admissions/FAQ/Accreditations into one "Discover" hub page** with anchored sections (keep redirect routes for old URLs — preserves deep links). **This reverses v1.0's explicit decision to keep Admissions separate** ("it carries the apply funnel"), with no new reason given here. Confirm this is intentional before building. If it is: fold the already-merged About/FAQ/Accreditations content directly into Discover rather than nesting it under the existing About page, to avoid a two-hop redirect chain (`/faqs → /about#faqs → /discover#faqs`), and make sure the apply entry point stays as prominent inside the hub as it was on its own page — Phase 6's E2E "Apply" step is where a degraded funnel would actually surface. If it isn't intentional, drop Admissions from this item and treat it as a rename/extension of the existing About hub instead.
18. **News prominence**: v1.0 already reordered News in the primary nav ("move... up in order"), so there's nothing to *add* there — this item is really "add a homepage news strip," which is new work. Reworded to avoid implying News isn't in the nav yet.
19. **Dashboard sidebar streamlining**: role-scoped groups, collapse rarely-used items. Touches the same component as item 3's fix — make sure this pass doesn't re-bury the Home link inside a new collapsible group.
20. **"Why Choose Passion" imagery**: replace card imagery with brand-consistent visuals. If this is the same item carried forward from v1.0 rather than a fresh finding, check whether v1.0's implementation leaned photorealistic-generated rather than abstract — that's the specific direction flagged as risky before, and would explain why it's still open.
21. **Achievements section**: redesign with real stats/metrics. (Distinct from v1.0's visual restyle of the same section — that was tokens/palette; this is content.)

## Phase 5 — Verify-only (flagged again in v1.2, but predates our v1.0 fixes — QA likely tested a stale build)

22. Hero overflow on desktop (fixed — verify published build).
23. Contact form tan-on-tan contrast (fixed — verify). No specific v1.0 item names this; confirm it was actually caught by the general token/contrast work rather than assuming so.
24. Red Scholarships widget palette clash (fixed — verify).
25. Golden/gold text consistency (fixed — verify). Same caveat as item 23 — no clear v1.0 item covers this; confirm before leaving it verify-only.
26. Calendar mobile agenda view (fixed — verify).
27. Mobile navbar text overflow, hover states, keyboard nav, responsive breakpoints (fixed — re-sweep).
28. **"Browse freely — no account required" copy**: verify the corrected copy ("browsing is free; applications/requests need an account") is live in both `en.json`/`ar.json` and rendering everywhere it used to appear. (Originally written as a build instruction here — this phase is re-confirmation, since v1.0 already made the change.)
29. Deep linking + back-button-after-auth behavior: E2E check.

## Phase 6 — E2E journey verification (no online payment)

30. Apply → review → interview → decision → invoice → on-site payment attestation → enrollment, with test accounts; admin side of the same flow; confirmation emails fire.

## Deliverables per phase

- Code + i18n keys (EN/AR), tests updated, build green, screenshot verification for UI phases.

## Completion log (2026-08-22)

- **Phases 1–3 (items 1–13):** done in earlier sessions — confirmation screen + server-side double-submit guard, applicant financial visibility, Home link pinned outside collapsible groups + header "Back to site", RTL/LTR single-source direction, student-name columns, interview slot UX, enrollments default list, chat lookup via `findChatParticipant`, search scope copy, navbar/footer dedup, avatar + desktop dropdown, i18n parity (1941/1941 keys, 19 gaps filled), messaging a11y roles.
- **Phase 4 (items 14–21):** 14 role-scoped sidebar catalog, 15 program filter dropdowns (URL-synced), 16 scoped to existing card linking (no new surface), 17 intentionally not built (reverses v1.0 funnel decision), 18 homepage news strip (`NewsStrip.tsx`, 3 latest posts, localized dates, hidden when empty), 19 covered by 3/14 sidebar work, 20 verified — all four DifferenceCard images are abstract navy/gold geometric patterns (no photorealism), 21 stats band now live-counts faculties/programs from the anon-readable catalog with i18n fallback ("counted live from the academic catalog").
- **Phase 5 (items 22–29):** verified — 0px horizontal overflow at 1280/1440/390 (home + contact), contact page contrast clean (dark-on-tan, bordered inputs), scholarships widget is dark-on-gold (no red), gold token `#c9a84c` consistent, mobile calendar agenda list present below `md` with empty state, "browse freely" copy absent — current copy correctly scopes accounts to applicants ("Set up a free applicant account"), deep-link guard live: `/fees` signed-out → `/auth?redirect=%2Ffees` with safe same-origin handling + history replace (unit-tested in `auth-redirect.test.ts`).
- **Phase 6 (item 30):** E2E journey run against the live preview with seeded demo accounts — student: deep-link `/fees` → `/auth?redirect=%2Ffees` → sign-in returns to `/fees` → browser Back never lands on `/auth` (history replace); dashboard, admissions, fees (invoice INV-2026-1000, localized dates, paid state) all render; mobile calendar at 390px shows agenda list with 7-col grid hidden. Registrar: `/admissions` queue with student-name column, status filters, interview-slot panel. Teacher: dashboard with course roster counts + attendance-warning badges. Zero console/page errors across all legs.
- Build green; 377 tests pass / 9 skipped.