# PIU Mobile App — Screens & Visual Specification

Audience: the mobile engineer/designer. This document lists **every screen the
mobile app should have**, what is on it, which API call feeds it, and the exact
visual rules (colours, type, spacing, imagery, states) needed to make the app
look like the same product as the web portal at `https://www.piu-syr.education`.

Companion files:

| File | Use it for |
| --- | --- |
| `02-mobile-design-reference.md` | The full design rationale, RTL rules, motion, accessibility |
| `04-api-reference.md` | Exact request/response of every endpoint referenced below |
| `01-mobile-backend-integration.md` | Auth (Supabase SDK), MFA, realtime, storage, assistant stream |
| `assets/` | Logos, icons, photography (inventory in §2.6) |

Everything below was read from the live web code (`src/styles.css`,
`src/components/layout/*`, `src/components/common/*`, `src/routes/_authenticated/*`,
`src/i18n/{ar,en}.json`). When in doubt, the web app is the source of truth.

---

## 1. Product framing

- **Two visual "worlds"** exist on the web and must be reproduced:
  1. **Public / brand world** (splash, onboarding, sign-in chrome): Deep Royal
     Blue `#003366` + Academic Red `#CC0000`, white paper, campus photography
     under a blue overlay. Ceremonial, image-led.
  2. **Signed-in app world** (everything after login): neutral light/dark
     surfaces, royal-blue primary, red only for danger/overdue, information-dense
     cards, flat borders instead of shadows. **This is 95 % of the mobile app.**
- **Arabic is the default language and RTL is the default direction.** English
  is the alternate. Use logical start/end everywhere.
- **Student first.** Teacher screens are a fast follow (§5). Admin, finance,
  registrar and CMS never ship on mobile.
- Institutional, not "startup": no purple/indigo gradients, no glassmorphism,
  no Inter/Poppins, no generic stock illustrations.

---

## 2. Visual foundation (copy these values verbatim)

### 2.1 Colour tokens — signed-in app

Hex values are converted from the web's OKLCH tokens (`src/styles.css`).
Name your mobile theme keys identically so future updates are a find-and-replace.

| Token | Light | Dark | Used for |
| --- | --- | --- | --- |
| `background` | `#FAFCFE` | `#070B14` | Screen background |
| `foreground` | `#0E1624` | `#F2F6F8` | Default text |
| `card` | `#FFFFFF` | `#0E1624` | Cards, sheets, list rows |
| `cardForeground` | `#0E1624` | `#F2F6F8` | Text on cards |
| `primary` | `#053069` | `#3A93E6` | Filled buttons, active tab, links, progress fill, focus ring |
| `primaryForeground` | `#FCFCFC` | `#070B14` | Text/icon on `primary` |
| `primary10` | `primary` @ 10 % | `primary` @ 10 % | Role chip, avatar fallback, empty-state icon circle |
| `secondary` | `#ECF3F8` | `#192230` | Secondary buttons, "secondary" badges |
| `secondaryForeground` | `#132139` | `#F2F6F8` | Text on `secondary` |
| `muted` | `#EFF2F5` | `#192230` | Skeleton bars, subtle fills, disabled |
| `mutedForeground` | `#4F5661` | `#95A0AB` | Captions, labels, meta text |
| `accent` | `#F8E6E4` | `#1E2735` | Hover/pressed row fill (light is red-tinted, dark is neutral navy) |
| `accentForeground` | `#790003` | `#F2F6F8` | Text on `accent` |
| `destructive` | `#D40C1A` | `#EE343B` | Danger buttons, overdue/absent/rejected badges, error text |
| `destructiveForeground` | `#FCFCFC` | `#070B14` | Text on `destructive` (dark uses dark text for AA contrast) |
| `border` / `input` | `#DADEE3` | white @ 12 % / 15 % | Card borders, dividers, input outlines |
| `ring` | `#053069` | `#3A93E6` | Focus outline (2 px) |
| `sidebar` (drawer bg) | `#053069` | `#0A121F` | Navigation drawer background |
| `sidebarForeground` | `#FCFCFC` | `#F2F6F8` | Drawer text |
| `sidebarAccent` | `#022659` | `#192230` | Active/pressed drawer row |
| `sidebarPrimary` | `#D40C1A` | `#EE343B` | Drawer badge/alert dot |
| `chart1..6` | `#0A2F77` `#005CB4` `#2B97EE` `#F06B00` `#EE343B` `#C20011` | same | Charts, progress rings |

### 2.2 Colour tokens — brand / public world (splash, onboarding, login chrome)

| Token | Light | Dark | Notes |
| --- | --- | --- | --- |
| `brand` | `#003366` | `#194D8A` | Deep Royal Blue — hero bands, splash |
| `brandDeep` | `#002244` | `#113D70` | Pressed/hover |
| `brandPressed` | `#001831` | `#042D59` | Active |
| `brandInk` | `#003366` | `#91C3F6` | Blue **text/icons** on paper |
| `crimson` (Academic Red) | `#BE0503` (spec `#CC0000`) | `#F75E54` | CTA accent, red buttons |
| `crimsonDeep` | `#9E0101` | `#DE3C37` | Pressed |
| `crimsonSoft` | `#FD7273` | `#FF918E` | Red text on blue background (5:1) |
| `navyPanel` | `#002B56` | `#14243C` | Raised panel on a blue surface |
| `paper` | `#FFFFFF` | `#101826` | Page/card |
| `surface` | `#F8FAFC` | `#090F1A` | Section tint |
| `ink` | `#404040` | `#DADEE3` | Body text on paper |
| `line` | `#CACACA` | `#414853` | Dividers |
| `live` | `#00BC7B` | same | "Admissions open" pulsing dot |

Legacy names still in older docs — `navy` = `brand`, `gold` = `crimson`,
`cream` = `surface`. **There is no gold/cream in the current identity**; if you
see `#C9A84C` / `#F6F4EF` anywhere, ignore them.

### 2.3 Typography

- Font family: **Cairo** (weights 400/600/700/800) for Arabic *and* Latin
  display; **Roboto** (400/500/700) as Latin body fallback. Load from Google
  Fonts or bundle the TTFs. Never substitute Inter/Poppins/SF.
- Web loads: `Cairo:wght@400;600;700;800` and `Roboto:wght@400;500;700`.
- Metric normalisation (do this — it keeps Arabic and English rows equal height):

| | English (LTR) | Arabic (RTL) |
| --- | --- | --- |
| Base scale | 1.00 | 0.97 |
| Body line-height | 1.5 | 1.7 |
| Heading line-height | 1.25 | 1.4 |

- Type ramp (mobile, base 16 pt before scale):

| Role | Size / weight | Web equivalent |
| --- | --- | --- |
| Page title (`PageHeader`) | 24 / 700, tracking −0.2 | `text-2xl font-bold tracking-tight` |
| Section / card title | 16 / 600 | `CardTitle` |
| Stat value | 24 / 700 | `Stat` tile |
| Body | 14 / 400 | `text-sm` |
| Caption / meta | 12 / 400 `mutedForeground` | `text-xs text-muted-foreground` |
| Badge | 12 / 600 | `text-xs font-semibold` |
| Button | 14 / 500 | `text-sm font-medium` |
| ID-card institution line | 10 / 600, letter-spacing +0.5 | `text-[10px] font-semibold tracking-wide` |

- Numbers, IDs, phone numbers, course codes and times stay LTR inside RTL text
  (wrap in an LTR isolate). Dates/currency format via the active locale
  (`ar-SY` / `en`); currency default `SYP`.

### 2.4 Shape, spacing, elevation

| Property | Value |
| --- | --- |
| Base radius | 10 px (`--radius: 0.625rem`) → cards/inputs/buttons 10 px, badges 6 px, chips/avatars full |
| Radius scale | sm 6 · md 8 · lg 10 · xl 14 · 2xl 18 |
| Grid | 4 pt. Screen padding 16 (phone) / 24 (tablet). Card padding 16–24. Section gap 24. List row gap 8–12 |
| Border | 1 px `border` on every card and input; **no drop shadows on inline cards** |
| Elevation | Only floating layers (bottom sheets, FAB, toasts, popovers) get a shadow: `0 10px 30px rgba(0,0,0,.12)` |
| Touch target | ≥ 44 × 44 pt |
| Icon size | 16 (inline), 20 (row leading), 24 (tab bar / header) |
| Header bar | 56 pt (`h-14`), bottom 1 px border, `background` fill, sticky |
| Focus | 2 px `ring` outline, 2 px offset |

### 2.5 Iconography

Web uses **lucide** exclusively. Use `lucide-react-native` (or Flutter
`lucide_icons`) so glyphs match 1:1. Stroke width 2 (1.75 on dense lists).
Do **not** mirror the logo, chart time axes, or media icons in RTL; **do**
mirror chevrons, back arrows and progress direction.

Screen → icon map (same as the web sidebar):

| Screen | Icon |
| --- | --- |
| Dashboard | `LayoutDashboard` |
| Calendar | `CalendarDays` |
| Courses / Library | `BookOpen` |
| Learning (lessons) | `BookMarked` |
| Assignments / Surveys / Enrollments | `ClipboardList` |
| Exams / Portal / Alumni | `GraduationCap` |
| Attendance | `UserCheck` |
| Timetable / Office hours | `CalendarClock` |
| Requests | `Inbox` |
| Support | `LifeBuoy` |
| ID card | `IdCard` |
| Fees | `Wallet` |
| Documents | `FileText` |
| Notifications | `Bell` |
| Messaging | `MessageSquare` |
| Announcements | `Megaphone` |
| Assistant | `Bot` (launcher uses `MessageCircleMore` / `X`) |
| Data protection | `ShieldCheck` |
| Settings | `Settings` |
| Sign out | `LogOut` |
| Language | `Languages` |
| Theme | `Sun` / `Moon` |
| Back to website | `Home` |
| Error state | `AlertTriangle` (in `destructive` @ 10 % circle) |
| Empty state | `Sparkles` (in `primary` @ 10 % circle) |
| Retry | `RotateCcw` |
| Offline reading | `Download` `WifiOff` `CloudOff` `Trash2` |

### 2.6 Imagery & assets (`docs/mobile/assets/`)

| File | Size | Use |
| --- | --- | --- |
| `piusad-logo.png` | 500 × 499, transparent | App-bar logo (40 px), auth card logo (48 px), assistant avatar, ID-card header (36 px on a white circle) |
| `piusad-logo-hero.png` | 954 × 952, transparent | Splash / onboarding / about screen |
| `favicon.png`, `apple-touch-icon.png` | 64², 180² | Source art for the app icon — regenerate adaptive icons from the logo at 1024² |
| `hero-hybrid-learning.jpg` | 1024 × 1280 portrait | **Current homepage hero.** Splash/onboarding background, under a `brand` overlay at 55–70 % |
| `hero-building.jpg` | 1280 × 1600 portrait | Alternate splash / "About the university" |
| `campus-life.jpg`, `graduation.jpg`, `community.jpg`, `leadership.jpg`, `research.jpg`, `business.jpg` | landscape | Onboarding carousel, empty-state headers at ≤ 30 % opacity under overlay |
| `pattern-campus.jpg`, `pattern-community.jpg`, `pattern-leadership.jpg`, `pattern-research.jpg` | tileable | Low-opacity (6–10 %) texture behind the drawer header or section headers |

Rules: photography always sits under a `brand` navy overlay (gradient
`brand` 80 % → 40 %) with white text; never place photography inside the
signed-in app's data cards. Ship WebP/AVIF at 1×/2×/3×; no image above 300 KB
in the bundle.

### 2.7 Theme switching & persistence

- Three modes: **System (default), Light, Dark** — same as the web
  `ThemeToggle`. Persist under key `piu.theme` (values `light` | `dark`).
- Persist locale under `piu.locale` (`ar` | `en`). Default `ar`.
- Apply theme before first paint (no flash); apply direction before first
  layout (restart the RN root if the platform requires it).

---

## 3. App shell & shared components

Replicate these once; every screen composes them.

### 3.1 Navigation structure

```text
Splash → (session?) → Sign in ─┬─ MFA challenge
                              ├─ Forgot password → "Sent" → Reset password (deep link)
                              └─ Magic link → "Sent"
Signed in → GET /me
   accountStatus == "approved" → App shell
   otherwise                   → Pending / Rejected screen (polls /me every 30 s)

App shell (student)
├─ Bottom tab bar (5): Home · Courses · Timetable · Fees · More
├─ Drawer / "More" list (grouped exactly like the web sidebar):
│    Overview:  Dashboard, Calendar
│    Academic:  Courses, Enrollments, Course selection
│    Learning:  Learning, Assignments, Exams (web hand-off), Attendance, Timetable
│    Services:  Requests, Support, My ID card, Fees, Library, Alumni, Surveys,
│               Documents, Data protection, Notifications, Student portal,
│               Announcements, Office hours, Messaging, Assistant
│    Admin:     Settings
└─ Header: logo+"PIU" (start) · page title · NotificationBell · avatar menu (end)
```

- Drawer background `sidebar` (`#053069` light), text `sidebarForeground`,
  active row `sidebarAccent` with 3 px `sidebarPrimary` start-edge bar.
  Drawer header: logo 40 px + "PIU" (`app.shortName`) + tagline in 12 pt @ 70 %.
- Group labels: `sidebar.overview` نظرة عامة · `sidebar.academic` الشؤون
  الأكاديمية · `sidebar.learning` التعلّم · `sidebar.services` الخدمات ·
  `sidebar.admin` الإدارة. Items are filtered by role (student sees the list
  above; teacher adds Grading, Gradebook, Teaching & leave, Proctoring).
- Bottom tab bar: `card` fill, 1 px top `border`, icon 24 + label 11 pt,
  active tint `primary`, inactive `mutedForeground`. Mirror order in RTL.

### 3.2 Header (`AppHeader`)

56 pt, `background` fill, 1 px bottom border. Start: drawer button
(`Menu`) or back chevron. Centre/start: title. End cluster: `NotificationBell`
(red count pill `destructive`, "9+" cap), avatar 32 px with initials on
`primary10`/`primary` text. Tapping the avatar opens a menu: name + email
header, **Settings**, **Language**, **Theme**, **Back to site** (opens the
public website), **Sign out** (`common.signOut` تسجيل الخروج).
A role chip (`roles.student` طالب) in `primary10` sits in that menu header.

### 3.3 PageHeader

Title 24/700 + optional description 14 `mutedForeground`; 1 px bottom border;
16 pt padding-bottom; optional action buttons at the end. Every screen starts
with it (on mobile, the title may collapse into the header bar on scroll).

### 3.4 Cards, lists, stats

- **Card**: `card` fill, 1 px `border`, radius 10, padding 16; `CardTitle`
  16/600 with optional trailing "Open →" ghost link.
- **List row**: 12 pt vertical padding, 1 px divider `border`, title 14/500,
  meta 12 `mutedForeground`, trailing `Badge`. Pressed fill `accent`.
- **Stat tile** (`Stat`): label 12 `mutedForeground` above value 24/700; 2-up
  on phone, 4-up on tablet, inside a card.
- **Progress bar**: 8 pt high, track `muted`, fill `primary`; attendance uses
  `destructive` fill when `atRisk`.

### 3.5 Badge — the only status colour system

Four variants, radius 6, padding 2 × 10, 12/600:

| Variant | Fill / text | Meaning |
| --- | --- | --- |
| `default` | `primary` / `primaryForeground` | positive/final (paid, approved, present, released, answered) |
| `secondary` | `secondary` / `secondaryForeground` | in progress / neutral info |
| `destructive` | `destructive` / `destructiveForeground` | overdue, absent, rejected, cancelled, at-risk |
| `outline` | transparent, 1 px `border`, `foreground` | open, pending, draft, other |

Status → variant maps (mirror exactly):

| Domain | default | secondary | destructive | outline |
| --- | --- | --- | --- | --- |
| Request `status` | `approved` | `in_review`, `closed` | `rejected` | `open` |
| Support ticket | `answered` | `resolved`, `closed` | — | `open`, `awaiting_student` |
| Invoice | `paid` | `partial`, `issued`, `sent` | `overdue`, `cancelled` | `draft` |
| Attendance status | `present` | `late` | `absent` | `excused`/other |
| Profile change | `approved` | `pending` | `rejected` | `cancelled` |
| Enrollment grade | released | — | — | in progress |
| Assignment | — | `submitted`/count | overdue | `not_submitted` |

Attendance rate text colour: `destructive` if `atRisk`, `foreground` if ≥ 90 %,
else `mutedForeground`. Format `xx.x%`.

### 3.6 Buttons

| Variant | Style |
| --- | --- |
| `default` | `primary` fill, `primaryForeground` text |
| `destructive` | `destructive` fill |
| `outline` | 1 px `border`, `background` fill, `foreground` text (quick actions use this at size `sm`) |
| `secondary` | `secondary` fill |
| `ghost` | no fill; `accent` on press |
| `link` | `primary` text, underline on press |
| Brand (public world only) | `brand` fill · `brandRed` (`crimson` fill) · `brandOutline` · `brandInverse` (white on blue) |

Heights: default 36, sm 32, lg 40, icon 36 × 36; radius 10. Loading state
shows `Loader2` spinner + `common.loading` "جارٍ التحميل…".

### 3.7 Data states (one shared component: `DataState`)

| State | Render |
| --- | --- |
| Loading | `ListSkeleton` — 3–4 bordered rows with two shimmer bars (`muted`), or `CardSkeleton` 3-up tiles on dashboard |
| Empty | Dashed 1 px `border` card, `Sparkles` in a `primary10` circle (56 px), title 20/600, description 14 `mutedForeground`, optional action buttons. Default title `empty.title`; dashboard uses `dash.nothingHere` "لا يوجد شيء بعد" |
| Error | Card with `AlertTriangle` in `destructive` @ 10 % circle, title `errors.routeTitle` "حدث خطأ ما", body mapped from code (`errors.forbidden` "ليس لديك صلاحية لعرض هذا المحتوى." · `errors.notFound` · `errors.rateLimited` · `errors.routeBody`), small mono line "ref: …" when the API returned `error.ref`, `outline` button **Retry** with `RotateCcw` |
| Offline | Same card style with `WifiOff`; show cached data with a `secondary` "Offline" badge when available |
| No student record | Special empty variant (`NoStudentRecordState`) with a **Contact registrar** button → Requests |

Toasts: bottom snackbar, `card` fill, 1 px border, 4 s; error toasts use a
`destructive` start-edge bar.

### 3.8 Forms

One column. `Label` 14/500 above `Input` (height 40, radius 10, 1 px `input`
border, focus ring `ring`), inline error 12 `destructive` under the field,
helper 12 `mutedForeground`. Web "Dialog" composers become **full-screen
sheets** on mobile with the primary button pinned above the keyboard.
Destructive confirmations use a native alert / `AlertDialog` (title, body,
Cancel `outline`, Confirm `destructive`).

### 3.9 Assistant launcher

Floating pill, bottom-end, 56 pt, `primary` fill (`brand` on public screens),
`MessageCircleMore` icon; expands with label `assistant.launch` "اسأل المساعد
الذكي". Opens a full-screen chat titled `assistant.title` "مساعد جامعة باشن"
with a `primary` header bar. Only shown for roles that have the assistant.

---

## 4. Student screens

Format per screen: **Purpose · Data · Layout · States · Actions**. Labels are
given as `i18n key` — English — Arabic; reuse the web strings (`src/i18n/*.json`).

### 4.1 Splash

- Full-bleed `hero-hybrid-learning.jpg` under `brand` gradient overlay,
  `piusad-logo-hero.png` centred at 40 % width, `app.name` — Passion
  International University — جامعة باشن العالمية الأمريكية below in 20/700
  white, `app.tagline` 14 @ 80 %.
- Checks secure-stored session → `/me` → routes (§3.1). Max 1.5 s, then
  proceeds regardless with skeletons.

### 4.2 Onboarding (first launch only, 3 slides, skippable)

Slides: "Study anywhere" (`campus-life.jpg`), "Track fees & requests"
(`graduation.jpg`), "Arabic / English, light / dark" (`community.jpg`). Each:
photo top 55 % under overlay, headline 22/700 `brandInk`, body 14 `ink`,
dots in `brand`, buttons `brand` **Continue** / ghost **Skip**. Language switch
(`Languages` icon) at the top-end on slide 1.

### 4.3 Sign in

Purpose: authenticate with Supabase (email + password; magic link; forgot).
Mirrors web `/auth` exactly — **no split hero**, a single centred card.

- `background` screen; top-end floating `LanguageToggle` + `ThemeToggle` (ghost).
- Card max-width 384, padding 24, 1 px border, radius 10, subtle shadow.
- Card header: logo 48 px on white circle + "PIU" (`app.shortName`), centred.
- Title `auth.title` — Sign in to your account — تسجيل الدخول إلى حسابك;
  subtitle `app.tagline`.
- Fields: `auth.email` Email البريد الإلكتروني · Password (secure, eye toggle).
- Primary full-width button `auth.submit` — Continue — متابعة.
- Text links under the form: `auth.forgotLink` "هل نسيت كلمة المرور؟",
  `auth.magicLink` "أرسل لي رابط دخول", "Create account" → opens the public
  `/apply` page in an in-app browser (sign-up is an admissions application,
  not an in-app form).
- Modes `forgot` and `magic` reuse the card with one email field; after submit
  show the **Sent** state: check icon, the email echoed, `outline`
  **Resend**, link `auth.backToSignIn`.
- MFA: if the SDK reports an AAL2 requirement, replace the form with the
  6-digit TOTP challenge (`MfaChallenge`): 6 boxes 44 × 52, auto-advance,
  **Verify** primary, "Use recovery code" link.
- Errors: inline `destructive` text; wrong credentials never reveal which
  field is wrong.

### 4.4 Reset password (deep link `piu://reset-password`)

Same card. Title `auth.resetTitle`; New password + Confirm password;
`auth.savePassword` primary. Without a valid recovery session show
`auth.resetLinkNeeded` and a link back to sign in.

### 4.5 Pending / Rejected account

Data: `/me` → `accountStatus` (`guest` or `pending` ⇒ pending; `rejected` ⇒
rejected; `approved` ⇒ leave this screen).

- Simple header (logo + "PIU" start; language/theme end) — no drawer.
- One card, max-width 576: title `account.pendingTitle` — Application under
  review — الطلب قيد المراجعة; body `account.pendingBody`.
- Rejected: title `account.rejectedTitle` "لم تتم الموافقة على الطلب", body,
  `Textarea` note, button `account.reapply` "طلب مراجعة جديدة".
- Footer link: sign out. Poll `/me` every 30 s and on foreground; navigate to
  Home when approved. No illustration (text-only, as on web).

### 4.6 Home / Dashboard (tab 1)

Data: `GET /dashboard` (+ `GET /notifications?unreadOnly=true&pageSize=5`).

- PageHeader title `nav.dashboard` "لوحة التحكم", description = user email,
  trailing `outline` badge with the term name (`data.term.name`).
- If `dashboard.availableRoles.length > 1`: segmented control to switch role
  (student / teacher …); re-request `/dashboard?role=<role>`.
- **Quick actions** row (horizontal scroll, `outline` `sm` buttons):
  New request → Requests composer · Courses · Exams · Documents.
- Widget list (single column on phone, 2-up ≥ 768 pt), each widget = card.
  Render by `widget.type`:

| Widget | Card |
| --- | --- |
| `student_identity` | 4 `Stat` tiles: student number · programme (locale name) · GPA · earned credits. Full width |
| `student_courses` | Title "Current courses", action "Open" → Learning; rows `code — title` + badge (`default` if `final_released` else `outline` "in progress") |
| `student_grades` | "Recent grades": rows `code · grade_letter` |
| `student_attendance` | "Attendance": red warning line if `breaches > 0`; per course: code, absence %, progress bar |
| `student_finance` | 2 stats: outstanding balance (money) · next due date; tap → Fees |
| `student_requests` | "Open requests", action → Requests; rows title + `outline` status badge |
| `announcements` | rows title (locale) + date; tap → Announcements |
| `no_student_record` | Explains no linked student record; button **Contact registrar** → Requests. Only widget shown in that case |

- Loading: `CardSkeleton ×4` + `ListSkeleton ×4`. Empty widget: `dash.nothingHere`.
- Pull-to-refresh. Cache last payload for offline display (badge "Offline").

### 4.7 Courses (tab 2)

Data: `GET /courses?scope=current|all`.

- PageHeader `nav.courses` "المقررات"; segmented **Current / All terms**.
- Card rows: code (mono-ish, LTR), title (locale), credits chip `outline`.
- Empty: `course.noCourses`; tap → Course detail.

### 4.8 Course detail

Data: `GET /courses/{courseId}` (raw overview object).

- Header: code + title (locale), programme name, instructors avatars (initials).
- Tabs (scrollable): **Lessons · Assignments · Exams · Grades · Announcements**.
- Cards from web: Description (`course.description`), Instructors, Weights
  (`grades.categories` name + weight %), My grade (`grades.enrollment`).
- Lessons list: `unit` group header, row with type badge `secondary`
  (`lesson.type`), title, `file_url` → in-app PDF/file viewer, `video_url` →
  player. Offer **Save for offline** (`Download`) per course — caches written
  lesson bodies only; shows `WifiOff`/`CloudOff` state and **Remove** (`Trash2`).
- Assignments rows: title, due date, badge (`destructive` "Overdue" if past
  due and `submission_status` ≠ submitted/graded; `secondary` "Submitted";
  `default` with score when graded & released).
- Exams rows: title, window (`starts_at`–`ends_at`), badges `default`
  "Open" when `window_open` else `outline`; `requires_mfa` lock icon. **Exams
  are taken on the web** — button "Open in browser" (proctoring rules live
  there). Do not build the exam runner in v1.
- Errors: 403 → `errors.forbidden` card; 404 → `course.notFound`.

### 4.9 Assignment detail & submission

Data: `GET/POST /assignments/{assignmentId}/submissions`.

- Full-screen sheet: title, description (rich text), due date, max score.
- If `submission` exists: status badge, `submitted_at`, content preview,
  `file_url` link, and once graded: score `x / max_score` (24/700) + feedback.
- Composer: `Textarea` content (max 20 000) and/or file picker → upload to
  Storage via SDK → `fileUrl`. Primary **Submit**; disabled offline. 422 when
  both empty; 403 when not enrolled or closed.

### 4.10 Timetable (tab 3)

Data: `GET /timetable[?termId]`.

- PageHeader `timetable.title` "الجدول الدراسي والقاعات", term badge.
- Day selector chips (Sun–Sat, `timetable.days.*`), default today; below, a
  vertical agenda of `entries` for that day sorted by `startTime`:
  time column (LTR `HH:MM`) · card with course code+title, `sessionType`
  badge `secondary` (lecture/lab/seminar/tutorial/exam), room `buildingCode
  roomNumber` badge `outline`, section number.
- "Next class" pill at top when today has a future entry.
- Empty: `timetable.noMeetings`; 404 → "No active term" empty state.

### 4.11 Attendance

Data: `GET /attendance`.

- PageHeader `attend.title` "الحضور والغياب" + `attend.subtitle`.
- Card **Overall** (`attend.overall`): big rate 32/700 coloured by rate tone,
  progress bar, stats present/late/absent/excused.
- Card **By course** (`attend.byCourse`): rows sorted worst-first with rate,
  progress bar, `destructive` "At risk" badge when `atRisk`.
- `NoStudentRecordState` when 403/no student.

### 4.12 Grades

Data: `GET /grades`.

- Group by `termId` (latest first). Row: course code/title, credits,
  `letter` + `score` when `released`, else `outline` "In progress".
- Footer button **Download transcript (PDF)** → `POST /documents/transcript`
  → decode base64 → native share/preview sheet.

### 4.13 Fees (tab 4)

Data: `GET /fees`, `GET /fees/invoices/{id}`, PDFs, `POST /payments/onsite`.

- PageHeader `fees.title` "الرسوم والفواتير", `fees.subtitle`.
- Balance card: 3 stats **Billed · Paid · Outstanding** (outstanding in
  `destructive` when > 0), currency from `balance.currency`.
- Tabs **Invoices · Payments · Scholarships**.
- Invoice row: `invoiceNumber`, due date, total, badge via invoice map.
- Invoice detail sheet: lines table (description, qty, unit, total),
  subtotal/discount/total/paid, payments list with receipt numbers, buttons
  **Download invoice PDF** (`POST /documents/invoices/{id}`), **Download
  receipt** per payment (`POST /documents/receipts/{receiptId}`), and
  **Declare on-site payment** (`Banknote`).
- Declare on-site payment sheet: amount, method `cash | bank_transfer`
  (segmented), reference (optional). Result reasons map to inline messages:
  `exceeds_outstanding` (show `outstanding`), `nothing_due`,
  `invoice_not_payable`, `claim_already_pending`. Pending declarations show
  `secondary` "Pending confirmation" with **Withdraw** (`Undo2`) in an
  AlertDialog.
- **Online card payment is frozen** — do not show a "Pay online" button.
- Scholarships: read-only award cards (title, amount, period) with an
  **Appeal** button only inside the 14-day window (web `MyScholarships`).

### 4.14 Requests

Data: `GET /requests`, `POST /requests`.

- PageHeader `nav.requests` "الطلبات", action `requests.new` "طلب جديد".
- Rows: title, type chip `outline`, status badge (request map), due date.
- Detail: header with status, description, **StageTimeline** — vertical list:
  `Check` (done, `primary`), `Dot` (current, `primary`), `Circle` (future,
  `mutedForeground`), each with stage label, approver role, SLA days; then
  **History** rows (action, from→to stage, actor, timestamp).
- Composer sheet: type (select from configured types), title (4–200),
  description (≤ 4000). Send `Idempotency-Key` = UUID per attempt.

### 4.15 Support

Data: `GET/POST /support/tickets`, `GET/POST /support/tickets/{id}`.

- Rows: subject, category chip, priority (`destructive` for `urgent`), status
  badge (ticket map), last activity.
- Thread screen: chat-style bubbles — own messages `primary10` end-aligned,
  agent messages `card` start-aligned, author name + time 12 pt; composer
  `Textarea` + `Send`. Internal notes never appear (API filters them).
- New ticket sheet: subject, category (technical/academic/financial/other),
  priority (low/normal/high/urgent), body.

### 4.16 Notifications

Data: `GET /notifications?page&pageSize&unreadOnly`, `PATCH /notifications`.

- Rows: unread = title 14/600 + 8 px `primary` dot; read = 14/400; message
  2-line clamp `mutedForeground`; relative time; `sourceSystem` chip `outline`.
- Header action `notifications.markAllRead` "تعليم الكل كمقروء".
- Tap → mark `{ids:[id]}` read and follow `link` (map web paths to screens:
  `/requests` → Requests, `/fees` → Fees, `/courses/:id` → Course detail …).
- Empty `notifications.empty` "لا توجد إشعارات". Infinite scroll by `page`.
- Realtime: subscribe to `notifications` inserts (see `01-…§6`) to bump the
  bell badge.

### 4.17 My ID card

Data: `GET /id-card`.

- PageHeader `idCard.title` "بطاقتي الجامعية", `idCard.subtitle`.
- Card preview mirrors the printed CR80 card (max-width 384, `overflow-hidden`):
  header band `primary` with logo 36 px on white circle + institution name
  10/600 uppercase-tracking; body: full name 18/600, definition list
  (programme, student number, card number, issued, expires) with 14 pt labels
  in `mutedForeground`; `secondary` badge with `IdCard` icon "Active".
- Below: **Download PDF** (web `PdfDownloadButton`) — the mobile facade does
  not expose the ID-card PDF yet; hide the button until an endpoint exists.
- Empty: `idCard.emptyTitle` "لم تُصدر بطاقة بعد" + `idCard.emptyBody`.
- Add **Brightness boost** toggle when the card is on screen (native nicety).

### 4.18 Documents

Combines the PDF endpoints: Transcript, Invoices, Receipts. Rows with
`FileText` icon → generate → share sheet. Show a progress spinner; PDFs are
generated on demand (1–3 s) and are **not** cached to disk beyond the OS
share temp file.

### 4.19 Profile & Settings

Data: `/me`, `GET/POST/DELETE /profile-changes`.

- PageHeader `nav.settings` "الإعدادات", `settings.subtitle`.
- Cards in order (as web): **Profile** (avatar upload via Storage SDK, name
  ar/en, email, phone — locked fields show a lock icon and **Request change**),
  **My data change requests** (`dcr.myRequests` "طلبات تعديل بياناتي") — list
  with profile-change badge map and **Cancel** on pending, **Privacy & data**
  (`privacy.title`: export/delete links open the web), **Preferences**
  (language, theme, notification toggles), **Terms**.
- Request-change sheet: field (`full_name_ar` | `full_name_en` | `email` |
  `phone`), requested value (2–200), reason (≤ 500).
- **Sign out** `destructive`-outline button at the bottom; **Delete account**
  routes to the web.

### 4.20 More (tab 5)

The grouped list from §3.1 (web sidebar order) with icons; role-filtered.
Secondary screens reached from here and kept thin in v1:

| Screen | Data / behaviour |
| --- | --- |
| Calendar | Month grid + agenda; event type chip `outline`; sources: timetable + exams + request due dates (client-side merge) |
| Enrollments | `GET /courses?scope=all` grouped by term; grade letter `secondary` |
| Course selection (Mufadala) | Web-only in v1 → open in browser |
| Library, Alumni, Surveys, Announcements, Office hours, Messaging, Data protection, Student portal | Web-only in v1 → open the authenticated web page in an in-app browser (session hand-off via magic link/`setSession`). Show them in the list so the information architecture matches |
| Assistant | Streams from `/api/rag/*` (SSE) — chat UI per §3.9; sources collapsible with `FileText` rows |
| Back to site | Opens `https://www.piu-syr.education` |

---

## 5. Teacher screens (fast follow)

Same shell; role switch on Home. All data currently comes from `/dashboard`
(teacher widgets) and `/courses/{id}`; grading writes remain web-only until a
mobile endpoint exists.

| Screen | Content |
| --- | --- |
| Home (teacher) | `teacher_courses` (rows with `outline` enrolled, `secondary` awaiting release, `destructive` attendance risk), `teacher_grading_queue` (2 stats), `teacher_recent_grades`. Quick actions: Grading · Gradebook · Content · Exams (all open web) |
| My courses | From `teacher_courses`; detail = §4.8 with instructor view (`viewer.isInstructor`) |
| Teaching & leave | Web-only in v1 (leave workflow, substitute picker) |

---

## 6. Screen-by-screen visual checklist (QA)

For each screen verify in **Arabic RTL light, Arabic RTL dark, English LTR
light, English LTR dark** on a 360 × 800 phone and a 768 × 1024 tablet:

1. Row heights identical in ar/en (metric normalisation applied).
2. Only the four badge variants are used; colours come from tokens, never
   literals.
3. Text on `primary`/`destructive` meets WCAG AA (≥ 4.5:1) — the dark tokens
   already do; do not lighten them.
4. Icons mirrored correctly (chevrons yes, logo no).
5. Skeleton → content → empty/error transitions use the shared component.
6. Photography only on splash/onboarding/empty-state headers, always under
   the blue overlay.
7. Reduced-motion setting disables reveal/slide animations (web `Reveal`
   respects `prefers-reduced-motion`).
8. No National ID, health or disability data anywhere on screen or in logs.
