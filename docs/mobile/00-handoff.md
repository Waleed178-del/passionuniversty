# Mobile App Handoff — PIU Platform

Audience: the engineer(s) building the iOS/Android client. This file is the entry
point; the companion documents in this folder carry the detail.

| Document | What it covers | Status |
| --- | --- | --- |
| `03-mobile-screens-and-visual-spec.md` | **Start here for UI.** Every screen, its data source, layout, states, exact light/dark colour tokens, typography, spacing, icons, imagery, RTL and QA checklist | current |
| `04-api-reference.md` | **Start here for data.** Definitive `/api/mobile/v1/*` contract: headers, envelopes, error codes, every request/response shape, route index | current |
| `01-mobile-backend-integration.md` | Background: backend surfaces, auth, realtime, storage, offline reasoning | background |
| `02-mobile-design-reference.md` | Background: original design reference (superseded by `03-…` where they differ) | background |
| `assets/` | Logos, icons and photography copied out of the web app for reuse |  |


No change to the web app is required to ship the mobile client. The backend is
already live and multi-client.

---

## 1. What the mobile app is (and is not)

The platform is a full university system: admissions, enrolment, courses and
lessons, assignments, exams with proctoring, attendance, grading, fees and
payments, requests and leave workflows, library, scholarships, alumni, surveys,
messaging, notifications, an AI assistant, and an operations/audit layer.

The mobile client is a **rendering and input layer only**. Every business rule
lives in the database (row-level security across ~91 tables, ~217 policies and
~85 triggers) and in server functions. Do not reimplement eligibility,
prerequisite, capacity, consent, or approval logic in the app — if a call is
refused, that is the system working correctly, and the app should show the
returned message.

Recommended first release scope (student role):

1. Sign in / sign up, forgot password, MFA challenge, pending-approval screen
2. Dashboard (next class, unread announcements, balance, upcoming deadlines)
3. Timetable and attendance
4. Courses → lessons → content, with offline reading of downloaded lessons
5. Assignments: view, submit, see grade and feedback
6. Grades and transcript view
7. Fees: invoices, receipts, on-site payment status, download links
8. Requests (documents, objections, leave) with status timeline
9. Notifications and messaging
10. Profile, ID card, language switch (Arabic/English)

Teacher/trainer role is a fast follow: teaching timetable, attendance taking,
gradebook entry, office hours, substitute requests. Admin and finance work stays
on the web.

---

## 2. Technical starting points

- **Stack**: React Native (Expo) or Flutter are both fine. Use the official
  Supabase SDK for the platform — it handles refresh-token rotation, which you
  should not write yourself.
- **Config** (build-time, never hardcoded in screens):
  ```
  PIU_API_BASE_URL=https://passionuniversty.lovable.app
  PIU_SUPABASE_URL=https://aywpcufkkzyoicgzgguv.supabase.co
  PIU_SUPABASE_PUBLISHABLE_KEY=<anon / publishable key — see 01-…§1>
  ```
  The publishable key is safe in the binary because RLS protects the data. The
  service-role key and any `*_SECRET` value must never reach a mobile build.
- **Preview host** for QA: `https://project--52f418b1-6eab-4300-af2f-22e87812493a-dev.lovable.app`.
  Preview and production share one database — treat preview writes as real.
- **Primary surface: the mobile REST facade** at `PIU_API_BASE_URL/api/mobile/v1/*`.
  Send `Authorization: Bearer <supabase access token>` and `Accept-Language: ar|en`;
  every reply is `{ "ok": true, "data": … }` or `{ "ok": false, "error": { code, message } }`.
  Full contract in `04-api-reference.md`. Build against this, not against raw
  tables, wherever an endpoint exists.
- **Secondary**: the Data API through the Supabase SDK (auth, realtime
  `postgres_changes`, storage uploads and signed URLs), with RLS enforced.
  There are no broadcast or presence channels.
- The `accountStatus` from `GET /api/mobile/v1/me` is the gate: only `approved`
  unlocks the app (`guest` → pending screen, `rejected` → rejected screen).


---

## 3. Non-negotiables

1. **Bilingual, RTL-first.** Arabic and English are equal citizens. Use logical
   layout (start/end, not left/right), mirror icons and navigation transitions,
   and never hardcode a text direction. Date, number and currency formatting
   follows the active locale.
2. **Sensitive data.** National ID is encrypted and access is logged; the app may
   only display it where the web app does, and every reveal is recorded. Never
   cache it on device. Health and disability data must not be stored at all —
   the backend blocks it by design.
3. **Tokens in secure storage** (Keychain / Keystore, `expo-secure-store`), never
   `AsyncStorage` in production, never in logs or crash reports.
4. **Offline** is read-only: downloaded lesson text and cached lists. Never queue
   writes for exams, grades, payments or attendance.
5. **Exams**: the proctoring rules (focus loss, violations) are enforced
   server-side. If you ship exams to mobile, replicate the violation reporting
   calls exactly as documented; otherwise hide exams and send students to the web.
6. **Errors**: server functions return a stable code plus a reference id. Show the
   message and the reference id — support staff search by that id.

---

## 4. Brand assets in this folder

Copied from the live web app, ready to drop into the mobile project.

| File | Use |
| --- | --- |
| `assets/piusad-logo.png` | Primary university logo (full colour, transparent) |
| `assets/piusad-logo-hero.png` | Full-size logo for splash and headers |
| `assets/piusad-logo-hero.png.asset.json` | Pointer to the same logo on the CDN; the `url` field is a public URL you can fetch directly |
| `assets/favicon.png`, `assets/apple-touch-icon.png` | Source art for the app icon; regenerate at required densities |
| `assets/hero-hybrid-learning.jpg` | Current homepage hero — preferred splash / onboarding background |
| `assets/hero-building.jpg` | Alternate campus background |

| `assets/campus-life.jpg`, `graduation.jpg`, `community.jpg`, `leadership.jpg`, `research.jpg`, `business.jpg` | Section and empty-state photography |
| `assets/pattern-campus.jpg`, `pattern-community.jpg`, `pattern-leadership.jpg`, `pattern-research.jpg` | Muted background textures behind headers and cards |

Photography is used at low opacity behind coloured overlays on the web; keep
that treatment so the two products look like one brand. `hero-hybrid-learning.jpg`
is the current homepage hero and the best splash/onboarding image;
`piusad-logo-hero.png` is the full-size logo.

### Core colours (full light/dark token table in `03-…`)

| Token | Value | Use |
| --- | --- | --- |
| Deep Royal Blue | `#003366` | Primary actions, headers, links |
| Blue tint surface | `#F2F6FB` | Light page background behind cards |
| Card / surface | `#FFFFFF` | Cards, sheets, list rows (light theme) |
| Academic Red | `#CC0000` | Destructive actions, overdue, violations |
| Dark background | `#0F1729` | Dark-theme page background |
| Dark surface | `#18213A` | Dark-theme cards and sheets |

The site is white-and-blue with a red accent for danger — the older gold and
cream values are retired, do not use them. Both light and dark themes ship, with
the user's choice persisted; `03-…` lists every token in both.

Typography: **Cairo** for Arabic and display, **Roboto** for Latin body. Corner
radius baseline 10 px.


---

## 5. Suggested delivery order

1. Config + Supabase client + auth flow (including MFA and pending approval)
2. Design system: colours, fonts, RTL scaffolding, base components
3. Dashboard + notifications (proves auth, server functions, realtime)
4. Courses and lessons + offline reading
5. Assignments, grades, timetable, attendance
6. Fees and requests
7. Teacher role

Each slice should be tested against the preview host with a real student account
before it is called done.
