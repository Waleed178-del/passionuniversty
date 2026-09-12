# Full QA Sweep: Every Role, Every Page

Goal: drive the real running site as each kind of user, exercise every page and feature, and deliver a written QA report with findings ranked by severity.

## Accounts used for testing

Existing real accounts cover: founder/admin, student, general staff, trainer, and one pending applicant. To cover the rest, temporary clearly-marked test accounts are created (all with `qa+<role>@piu-syr.education`-style addresses and "QA Test" names) for:

- teacher, registrar, dean, department head
- student affairs, examinations/exam board, finance
- company/partner, plus a fresh applicant and a rejected applicant

Every test account and every record created during the sweep is listed in the report's cleanup appendix, and removed at the end unless you ask to keep them.

## What gets tested

For each role, in Arabic and English, light and dark, on phone and desktop:

1. Sign in, and the account-state screens (pending approval, rejected, sign-out).
2. Landing screen after sign-in and the side menu: every link that role can see opens, shows real content, and no page shows an error or blank body.
3. Links the role should NOT see are also requested directly, to confirm access is refused rather than leaking data.
4. The role's real work, submitted end to end: application intake and decisions, student records, programmes and courses, enrolment and course selection, lessons and assignments, exams and monitoring, grading and grade release, attendance, timetable and calendar, fees and invoices and on-site payment recording, service requests and staff leave, documents and ID cards, library, scholarships, alumni, surveys, support tickets, messaging, announcements and notifications, the assistant, reports and analytics, administration and settings.
5. Public site: every public page, both languages, forms actually submitted (application, contact), footer and social links, and the sitemap.
6. Mobile app endpoints: each mobile address called with a real signed-in token to confirm it answers correctly and refuses other people's data.

## Checks applied on every screen

- No error screen, no blank page, no untranslated raw labels.
- Arabic reads right-to-left with correct numbers; nothing overlaps or overflows at phone width.
- Empty states and loading states look intentional.
- Forms validate, save, and show confirmation; saved values survive a reload.
- Buttons and links go somewhere real; no dead ends.
- Sensitive data (National ID, other people's records) never appears where it shouldn't.

## Deliverable

`docs/qa/QA-REPORT-2026-09-12.md`, containing:

- Summary verdict and counts by severity.
- Role-by-role results table: feature, expected, observed, pass/fail.
- Findings list: what is broken, where, how to reproduce, severity, suspected cause.
- Access-control results (who could reach what).
- Language/dark-mode/phone-layout issues, with screenshots saved alongside.
- Anything that could not be tested, and why.
- Cleanup appendix of every test account and test record created.

## Technical notes

- Sessions are minted per test user and restored into the browser (cookies + local storage) before visiting protected routes; no credentials appear in the report.
- Roles are granted through `user_roles` inserts under the existing two-role limit and founder protections; founder-only powers are not simulated.
- Screenshots are captured at 390px, 820px and 1280px widths; contrast and RTL are checked in-page.
- Mobile endpoints are exercised with real bearer tokens against `/api/mobile/v1/*`.
- Fixes are NOT applied in this pass — the report comes first, then you decide what to fix and in what order.

## Expected effort

This is a long sweep: roughly 30 signed-in pages times a dozen role/language/theme combinations, plus public pages and API calls. Results are reported in batches so you see findings as they come in.
