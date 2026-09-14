# 4 — Design reference

Taken from the university visual identity guide and the live implementation
(`src/styles.css`, `src/routes/m/*`). Verified 2026-09-14.

## 4.1 Colour

| Role | Value |
| --- | --- |
| Primary (Deep Royal Blue) | `#003366` |
| Primary hover / pressed | `#002244` / `#001830` |
| Accent & destructive (Academic Red) | `#CC0000` |
| Page background (light) | `#FAFCFE` |
| Surface | `#FFFFFF` |
| Border / light grey | `#CCCCCC` |
| Body text / dark grey | `#444444` |

Red is for alerts, overdue balances and destructive actions only — never as a
decorative second brand colour. Both light and dark themes ship; light is the
default and the student's choice is remembered.

## 4.2 Type

- Arabic and display: **Cairo** (400/600/700/800).
- Latin body: **Roboto** (400/500/700).
- Arabic needs slightly more line height than Latin at the same size; keep it.
- Numbers in Arabic UI use Arabic-Indic digits where the web portal does
  (metrics, counters); keep amounts and dates consistent with the portal.

## 4.3 Layout

- 4pt spacing scale; 16pt screen gutters on phones.
- Minimum touch target 44×44pt.
- Corner radius: 12pt cards, 8pt controls.
- One elevation for cards — a soft shadow, not a stack of depths.
- Logo always on a **circular white plate** wherever it appears over colour or
  photography; only the tab/launcher icon uses the transparent artwork.

## 4.4 Arabic-first

Arabic is the default language and RTL is the default direction. Mirror
navigation, back arrows, progress and list chevrons. Use start/end spacing, not
left/right. English is a toggle, not a fallback.

## 4.5 Screen inventory

Mirrors the live student surface at `/m`:

| Screen | Data |
| --- | --- |
| Splash / gate | `GET /me` → home, awaiting-approval, or blocked |
| Home | `GET /dashboard` — balance, next class, unread count, quick actions |
| Timetable | `GET /timetable` — weekly grid, today first |
| Courses | `GET /courses` — cards by term |
| Course detail | `GET /courses/{id}` + `/materials` — units, lesson text, files |
| Grades | `GET /grades` — per course, released only |
| Fees | `GET /fees`, invoice detail, PDF, on-site declaration |
| Attendance | `GET /attendance` |
| Documents | transcript / invoice / receipt PDFs, student card |
| Notifications | list + mark read |
| Requests & support | own requests, tickets, replies |
| More | profile, change requests, language, theme, sign out |
| Admission status | for applicants awaiting a decision |

Empty, loading and error states are required on every screen; the error copy is
the `message` from the API, shown as-is.

## 4.6 Assets

`assets/` in this folder holds the logo (plated and transparent), touch/launcher
icons and the approved photography. Do not recolour, rotate, crop or add effects
to the crest, and do not source university imagery from anywhere else.
