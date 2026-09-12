# PIU Student Mobile App

A separate, phone-first student app that lives at `/m` in this project, connects to the same backend, and can be installed on a phone home screen. It is its own app surface: its own navigation, its own layout, its own shell — the existing website and staff portal are untouched.

Arabic-first with English, light and dark themes, same colours, fonts and status colours as the portal.

## What the student gets

Five bottom tabs, plus supporting screens:

1. **Home** — greeting, account status, today's classes, next assignment deadlines, unpaid balance, unread notifications.
2. **Courses** — enrolled courses; course detail with instructor, schedule, materials, assignments; assignment detail with file submission.
3. **Timetable** — weekly view and a day list, with today highlighted.
4. **Fees** — balance, invoices, receipts, secure PDF download links, onsite payment reference. No online payment.
5. **More** — grades, attendance, requests, support tickets, notifications, my ID card, documents, profile and settings (language, theme, sign out).

Entry screens: splash, first-launch intro (skippable), sign in, password reset, and the pending/rejected account screen.

Offline: previously opened screens stay readable without a connection; anything that changes data is refused with a clear message instead of pretending to succeed.

## What it will not include

Teacher, registry, finance, admin and content-management screens; online card payment; National ID handling; exam proctoring. Students only see their own data.

## Build order

**Phase 1 — Shell**
`/m` layout with bottom tabs, header, safe-area padding, RTL, theme switch shared with the site, splash, intro, sign in, reset password, pending/rejected. Installable app manifest and icons; offline caching limited to reads.

**Phase 2 — Core tabs**
Home, Courses (list, detail, assignment detail + submission), Timetable, Fees.

**Phase 3 — Supporting screens**
Grades, attendance, requests, support tickets, notifications, ID card, documents, profile and settings.

**Phase 4 — Polish and QA**
Loading/empty/error/offline states on every screen, animations matching the site, then a pass on a phone-sized viewport in Arabic and English, light and dark, checking each screen against the existing screen specification checklist.

I will pause after each phase for your review.

## Technical notes

- New routes under `src/routes/m/` with their own layout route; the existing `_authenticated` portal and public site are not modified. Route guard reuses the current session/account-status logic (`auth-redirect`, account gate) rather than a second copy.
- Data comes from the existing server modules through the same server functions the portal already uses (dashboard, courses, timetable, grades, fees, attendance, requests, support, documents, id-card). No duplicated business logic, no new tables, no schema or policy changes. The `/api/mobile/v1/*` REST facade stays as-is for the eventual native client; the web app calls server functions directly.
- Auth and reads stay caller-scoped so row-level security applies; no privileged client, no service key, private files only via signed URLs.
- Design tokens, `Reveal`/`PageTransition`, `Badge`, `EmptyState`, `CourseGate` and other shared components are reused; mobile-specific chrome (tab bar, sheets, sticky headers) is new and phone-only.
- Bilingual strings added to `src/i18n/{ar,en}.json` under a mobile namespace; no hardcoded copy.
- `public/manifest.webmanifest` added, `public/sw.js` extended to cache the `/m` shell; GET-only caching rule preserved.
- Verification per phase: typecheck, build, and Playwright runs at 390x844 in both languages and themes, with console errors treated as failures.
