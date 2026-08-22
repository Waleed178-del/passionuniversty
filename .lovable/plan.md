# QA Report v1.2 — Remediation Plan

Source: `PIU_QA_Testing_Report_v1.2.pdf` (Aug 22, 2026). Online payment gateway work is **excluded** per standing decision (on-site payment confirmation is the payment model). Items already fixed in the v1.0 remediation are listed as verify-only regression checks.

## Verified against codebase
- Application submit (`AdmissionWizard.tsx:145`): success = toast only. No confirmation screen, no reference number, form stays live → double-submit possible. **Confirmed gap.**
- Sidebar has a `Home` link (`AppSidebar.tsx:284`) but QA couldn't find it → discoverability problem, not a missing feature.
- No "chat lookup" implementation found — assistant exists but lookup is not wired. **Confirmed gap.**
- `/fees` has invoices/receipts for enrolled students, but applicants get no financial trace after applying. **Confirmed gap.**

## Phase 1 — Critical: Application & financial feedback loop
1. **Post-submission confirmation screen**: after wizard submit, replace the form with a dedicated success view — application reference number, submitted data summary, status tracker, "what happens next" (review → interview → decision → fees), and links to dashboard/fees. Disable/hide the form once submitted (idempotency guard against double-submit).
2. **Financial visibility for applicants**: surface application-fee/tuition invoice + on-site payment status + payment history on the confirmation screen and `/fees` from the moment the application exists (not only after enrollment). No online payment — shows the on-site attestation status.
3. **Dashboard → Home**: add a prominent "Back to site" link in the authenticated header (`AppHeader`), keep the sidebar one.

## Phase 2 — Critical: Admin dashboard fixes
4. **RTL/LTR auto-toggle bug**: direction flips without language change. Audit `useDirection` + all `dir=` writers; make direction derive from one source (i18n language) only.
5. **Admission requests table**: add Student Name column (join profiles), keep number/status/nationality/created/actions.
6. **Interview slots UX rebuild**: student picker when creating slots, enable/fix the Open action after publish, invalidate the interview list query on publish.
7. **Enrollments tab**: default to full list; filters optional on top.

## Phase 3 — High: Support & navigation
8. **Chat lookup**: fix or wire the lookup in the assistant/messaging flow; add error state if the backend is unreachable.
9. **Search scope clarity**: placeholder + helper text stating what site search covers (programs, news, pages); no behavior change.
10. **Navbar/footer dedup**: remove navbar items duplicated in the footer.
11. **Profile icon**: avatar with initials instead of raw email in the header.
12. **Profile drawer**: render only on mobile (`<md`), desktop uses dropdown menu.
13. **Language loading flash**: preload both i18n bundles (or suspense fallback) so About and other pages never render untranslated keys.

## Phase 4 — Medium: Purpose & IA
14. **Programs/Faculties tabs in dashboard**: give them purpose for enrolled students (syllabus links, progress) or hide by role.
15. **Programs page filtering**: replace with simple faculty + degree-level dropdowns.
16. **Program cards**: link each card to its `programs-info.$programId` detail page; enrich card content.
17. **Consolidate About/Admissions/FAQ/Accreditations** into one "Discover" hub page with anchored sections (keep redirect routes for old URLs — preserves deep links).
18. **News prominence**: add News to primary nav and a homepage news strip.
19. **Dashboard sidebar streamlining**: role-scoped groups, collapse rarely-used items.
20. **"Why Choose Passion" imagery**: replace card imagery with brand-consistent visuals.
21. **Achievements section**: redesign with real stats/metrics.

## Phase 5 — Verify-only (fixed in v1.2 pre-dates our v1.0 fixes, likely tested stale build)
22. Hero overflow on desktop (fixed — verify published build).
23. Contact form tan-on-tan contrast (fixed — verify).
24. Red Scholarships widget palette clash (fixed — verify).
25. Golden/gold text consistency (fixed — verify).
26. Calendar mobile agenda view (fixed — verify).
27. Mobile navbar text overflow, hover states, keyboard nav, responsive breakpoints (fixed — re-sweep).
28. **Misleading "Browse freely — no account required"** copy: correct the claim (browsing is free; applications/requests need an account).
29. Deep linking + back-button-after-auth behavior: E2E check.

## Phase 6 — E2E journey verification (no online payment)
30. Apply → review → interview → decision → invoice → on-site payment attestation → enrollment, with test accounts; admin side of the same flow; confirmation emails fire.

## Deliverables per phase
- Code + i18n keys (EN/AR), tests updated, build green, screenshot verification for UI phases.
