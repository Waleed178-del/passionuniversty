# Phase 5 — Module Completeness

## Assessment (current state)

- **Courses**: `/courses` is an admin CRUD table only (list + create/edit/delete dialog). No single-course view. Data exists in `courses`, `course_content` (type/body/file_url/video_url/order — no week/unit field), `course_instructors`, `assignments`, `assignment_submissions`, `exams`, `enrollments` (with `computed_total`, `grade_code`), `course_grade_categories`.
- **Calendar**: no calendar route, no calendar library. `react-day-picker` and `date-fns` are already installed — enough for a custom month/week grid, no new dependency needed. Event sources exist: `class_sessions`, `assignments.due_date`, `exams`, `academic_terms`.
- **Public pages**: `/about`, `/news`, `/faqs`, `/accreditations` are hardcoded React components reading text from i18n JSON. `cms_pages` exists (`slug`, `title_ar/en`, `body_ar/en`, `is_published`, `updated_at`) and is managed at `/cms`, but nothing on the public site reads it. Missing fields: type/category, `published_at`, excerpt, SEO meta, featured image, ordering.
- **Admissions**: `admissions` has only `student_id`, `status`, `decision_date`, `notes`. No interviews, no slots, no conditional-offer fields. `/admissions` is a review list.
- **AI paths**: `/ai` (keyword-grounded, uses `src/lib/ai-assistant.functions.ts`) and `/assistant` + `/knowledge-base` (RAG via `src/services/ragApi.ts`). They share no code, so `/ai` can be removed cleanly.
- **Email**: no outgoing email sending exists (only Supabase auth mails for reset/magic link); no sending domain configured. Per your decision, this phase uses in-app notifications only (`notifications` table), with an `email_templates`-ready structure so real email can be switched on later.

## What gets built

### 1. Course overview page (`/courses/$courseId`)

Header: code, title, term, instructors, credits, enrollment count, plus quick actions (message instructor, open gradebook, back to list).

Tabs:
- **Overview** — description/objectives, syllabus link if present.
- **Content** — `course_content` grouped by unit, showing text bodies (sanitized), file links, video embeds; read-only for students.
- **Assignments** — sorted by due date with per-student status (not submitted / submitted / graded) and grade.
- **Exams** — dates and windows; the "take exam" link is enabled only inside the window.
- **Grades** — student sees own weighted breakdown (Phase 2 math); instructor gets a link to the existing gradebook.
- **Announcements** — course announcements from CMS/notifications where available.

`/courses` list rows become clickable and lead here; the existing CRUD stays for admins.

### 2. Calendar (`/calendar`)

Month/week toggle, color-coded by type (session, deadline, exam, milestone), click for detail popover with a link to the related page, and iCal export of the visible range.

Role-scoped events: students see their enrolled sessions/deadlines/exams; instructors see their own courses; registrar/admin additionally see term milestones. Realtime refresh reuses the Phase 4 hook.

### 3. CMS-driven public pages

Fixed routes keep their designed layouts; text comes from the CMS by slug (`about`, `faqs`, `accreditations`), falling back to current i18n copy when a page is unpublished — so nothing breaks during migration. `/news` lists CMS entries of type `news` newest-first with a detail page `/news/$slug`. `/cms` gains fields for type, publish date, excerpt, SEO title/description and featured image, plus publish/unpublish. Rendering is sanitized with the Phase 1 pipeline; route `head()` uses CMS SEO fields.

### 4. Admissions: self-service interviews + decisions

- Interviewers/staff publish availability slots; applicants book one from the applicant view.
- Booking creates an interview record and an in-app notification (email-ready).
- Interviewer marks the interview complete with notes and a result.
- Staff decide admit / reject / conditional (with conditions text); applicant sees the outcome and can accept or decline a conditional offer; staff are notified on acceptance.

### 5. Retire `/ai`

Delete the `/ai` route and `src/lib/ai-assistant.functions.ts`, remove its sidebar entry and i18n keys, and update `docs/rag-api-contract.md` / `ROADMAP.md` so `/assistant` is the single AI path. `/knowledge-base` and the RAG service are untouched.

## Technical notes

- **Migration** (one approval): `cms_pages` gains `type`, `published_at`, `excerpt_ar/en`, `meta_title_*`, `meta_description_*`, `featured_image_url`, `sort_order`; `course_content` gains `unit` label; new `interview_slots` (interviewer, start/end, is_available, booked_by) and `interviews` (applicant, slot, mode/location or URL, interviewer, notes, result, status); `admissions` gains `decision`, `conditions`, `offer_response`, `offer_responded_at`. RLS: anon SELECT on published `cms_pages` only; applicants read/write only their own interview rows; staff/registrar manage slots and decisions. GRANTs included per table.
- **Server functions**: `src/lib/courses.functions.ts` (+ `.server.ts`) for the course overview bundle; `src/lib/calendar.functions.ts` for role-scoped events over a date range; `src/lib/cms.functions.ts` (public reads, anon-safe publishable client); `src/lib/admissions-workflow.functions.ts` for slots, booking, completion, decisions, offer responses — each with auth middleware and audit logging via the Phase 1 helpers. Public CMS reads stay unauthenticated so `/about` etc. still prerender.
- **UI**: new `src/components/calendar/*` and `src/components/courses/*`; reuse `PageHeader`, `DataState`, `RichText`, `StageTimeline` patterns; new i18n keys in both `en.json` and `ar.json`.
- **Dependencies**: real data exists for content, assignments, exams, grades, sessions and terms (Phase 3/4 seeded), so nothing needs mocking. Only email delivery is deferred — decision/interview messages go to the in-app notification centre this pass.

## Out of scope

Bulk import, attendance marking UI, e-payments UI, SLA tracking, real email delivery, video interviews, pagination/exports beyond news listing.
