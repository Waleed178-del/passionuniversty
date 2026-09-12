# Phone-Screen Responsiveness Hardening

## Goal
Make the existing public website and signed-in portal comfortable and reliable on common phone ratios from 320–430px wide, in both Arabic and English, without redesigning the product or changing business logic.

## Current baseline
- Public pages tested at 320×700, 360×800, 390×844, and 430×932 show no page-level horizontal overflow or browser errors.
- The public navigation already uses a mobile drawer, and the signed-in portal already uses an off-canvas sidebar.
- Remaining risks are usability rather than total breakage: cramped multi-control headers, 32–36px touch targets, dense card spacing, dialogs that can exceed short screens, fixed-width form controls, tab strips, action rows, and data tables that require careful phone behavior.

## Phase 1 — Shared responsive foundations
- Make global page gutters and vertical spacing phone-first while preserving current tablet/desktop spacing.
- Change shared multi-item heading rows to safe mobile grids with `minmax(0,1fr)`, `min-w-0`, truncation/wrapping, and fixed controls that never crush titles.
- Give primary interactive controls a minimum 44px phone touch target while retaining compact desktop density where appropriate.
- Make shared cards use smaller phone padding and restore current padding at `sm`/`md` widths.
- Make dialogs use viewport-aware width, height, safe-area margins, and internal scrolling on short phones.
- Make sheets respect safe-area insets and avoid exceeding narrow viewports.
- Make tab lists horizontally scrollable with stable-height triggers instead of compressing or wrapping unpredictably.
- Make pagination stack cleanly on narrow screens and keep navigation buttons touchable.
- Add reusable phone-safe action-row and overflow behavior through shared components/utilities rather than repeating page-specific fixes.

## Phase 2 — Shared shells and navigation
### Public website
- Convert the public top bar to a strict two-column grid: shrinkable identity area plus fixed controls.
- Preserve the current logo, theme, search, menu, language, account, and apply behavior while preventing collisions in Arabic and at 320px.
- Ensure the navigation drawer, sticky apply bar, assistant launcher, and footer respect phone safe areas and do not cover content or each other.
- Tighten section padding and heading scale only on phones; preserve the established visual identity and desktop composition.

### Signed-in portal
- Convert the signed-in header to a phone-safe grid and maintain access to sidebar, search, notifications, home, language, theme, profile, and sign-out.
- Increase the sidebar trigger and compact header icons to phone touch size.
- Keep the mobile sidebar within the viewport, scrollable, and closed after navigation.
- Reduce authenticated main-content gutters on the smallest screens while preserving `md`/desktop density.
- Ensure loading, empty, error, and toast states fit without horizontal clipping.

## Phase 3 — Forms, filters, and content controls
- Audit public application, sign-in, admissions, contact, search, and programme/faculty controls at narrow and short phone ratios.
- Stack label/control and filter/action rows on phones; restore inline layouts at `sm` or `md`.
- Replace fixed minimum widths that force overflow with `w-full min-w-0` on phones and bounded widths on larger screens.
- Make multi-step controls, chips, badges, and status trackers wrap or scroll intentionally with no clipped text.
- Ensure form fields, selects, uploads, and submission buttons are full-width where that improves phone ergonomics.
- Keep validation and help text readable in Arabic and English without changing wording or behavior.

## Phase 4 — Dense signed-in data screens
- Audit role-visible screens for students, teachers/trainers, staff, and administrators, prioritizing dashboard, courses, assignments, exams, grades, attendance, timetable, requests, admissions, fees, documents, reports, and settings.
- Use responsive card/list presentations for essential phone workflows where a desktop table is impractical.
- Keep tables for genuinely tabular comparison, with an explicit scroll container, stable minimum width, visible scroll affordance, and sticky identity/action columns only when they improve usability.
- Prevent row actions, filters, date selectors, charts, and status badges from being clipped or pushed off-screen.
- Preserve every existing permission check, query, mutation, and workflow.

## Phase 5 — Verification and regression gates
- Test 320×700, 360×800, 390×844, and 430×932 in Arabic and English, light and dark themes.
- Check public routes and representative signed-in routes for every available role.
- Validate portrait orientation, short viewport heights, on-screen keyboard/form behavior, drawer/dialog scrolling, sticky elements, and safe-area spacing.
- Automatically fail the phone audit for page-level horizontal overflow, overlapping controls, clipped dialogs, inaccessible actions, or browser errors.
- Capture visual baselines for the homepage, application, authentication, dashboard, one form-heavy screen, one table-heavy screen, and one dialog/drawer flow.
- Re-run focused tests, type checks, and the preview build; inspect diagnostics before completion.

## Technical constraints
- Keep TanStack routing, current design tokens, Arabic RTL behavior, light/dark themes, and existing animations.
- Use shared components first; page-specific changes only where the content genuinely differs.
- Do not change database schema, APIs, permissions, role behavior, billing, admissions rules, or mobile `/m` functionality.
- Do not hide essential data or actions merely to make a page fit.
- Do not globally shrink text below accessible reading sizes.
