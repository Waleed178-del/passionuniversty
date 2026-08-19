# 40 — Content Access & Learning Pipeline

## 1. What "content" means here

| Artefact | Table | Delivery |
| --- | --- | --- |
| Lessons / units | `course_content` (`unit`, `type`, `title_ar/en`, `body`, `file_url`, `video_url`, `order`) | JSON via server fn; files/videos as storage refs |
| Assignments | `assignments`, `assignment_submissions` | file upload to `submissions` bucket |
| Exams | `exams`, `exam_sections`, `exam_questions`, `question_bank`, `exam_attempts`, `exam_attempt_questions`, `exam_answer_grades`, `exam_results`, `exam_violations` | JSONB answers, server-graded |
| Attendance | `class_sessions`, `attendance_records`, `course_attendance_summary` | derived summaries |
| Grades | `course_grade_categories`, `enrollments.computed_total`, `final_released` | weighted engine in `src/lib/grading.ts` |
| Announcements | `notifications` filtered by `link` | per-user rows |

`content_type` enum: `text | file | video | mixed`.

## 2. Load path for a course page

`/courses/$courseId` → `getCourseOverview` (server fn) →
`resolveCourseAccess()` then `buildCourseOverview()` in
`src/lib/courses.server.ts`.

`resolveCourseAccess` reads roles, the caller's `students` row,
`course_instructors`, and `enrollments`, and returns
`allowed = isStaff || isInstructor || isEnrolled`.

`buildCourseOverview` then issues one batched wave of queries
(`Promise.all`: instructors, enrollment count, lessons, assignments, exams, grade
categories) plus a student-scoped wave (submissions, the student's own enrollment
row) and announcements. Everything runs through **the caller's** RLS-scoped
client, so the assembly is a performance optimisation, not a privilege escalation.

Two derivations happen server-side on purpose:
- `submission_status` (`not_submitted | submitted | graded`) and `score` — the
  score is only attached when `assignments.grades_released` is true;
- `window_open` for each exam (published **and** inside `starts_at..ends_at`).

Both must stay server-side: a client-side `grades_released` check would be a
disclosure bug.

## 3. Media, files, and video

- Storage buckets (all **private**): `media`, `private-docs`, `avatars`,
  `submissions`.
- DB columns store a **storage reference** `bucket::path` (`src/lib/storage.ts`:
  `makeStorageRef` / `parseStorageRef`), never a public URL. Rendering resolves a
  short-lived signed URL.
- Uploads go through `uploadFile()` only — one chokepoint that enforces
  `MAX_UPLOAD_BYTES` (20 MB), the MIME allow-list (images, PDF, Office, txt,
  `video/mp4`), the server-side upload budget (`storage.upload` 40 files / 10 min
  and `storage.upload_bytes` 200 MB / 10 min), and a UUID-prefixed sanitised path.
- Paths are user-scoped (`<userId>/…`) so Storage RLS can express ownership.

**Gap / open question — there is no CDN or streaming pipeline.** No HLS/DASH
manifest, no transcoding, no signed CDN edge. `video/mp4` is served as a single
private object over a signed URL, which means: no adaptive bitrate, no seek-ahead
optimisation, and each signed URL expiry interrupts long playback. If video is
strategic, this is the largest missing piece in the learning pipeline and needs a
product decision (external video host vs. platform CDN + transcoding).

## 4. Progress tracking and data integrity

What exists:
- Assignment progress = existence of an `assignment_submissions` row (+
  `graded_at`).
- Exam progress = `exam_attempts` (`started_at`, `submitted_at`, `locked`,
  `voided`, `violation_count`, `graded_at`, `answers` JSONB).
- Attendance = `attendance_records` (`present|absent|late|excused`) rolled into
  `course_attendance_summary`.
- Course grade = weighted categories; `course_grade_categories.weight` totals are
  guarded by `enforce_category_weight_total()` (must not exceed 100).
- Grade visibility is gated by `grades_released` / `final_released`, released
  through `src/lib/grade-release.server.ts`.

What does **not** exist: per-lesson completion. There is no
`content_progress`/`lesson_views` table, so "student viewed lesson 3" is not
recorded anywhere. Any dashboard percentage today derives from assignments,
exams, and attendance only.

**Gap / open question:** if per-lesson completion is required (it usually is for
accreditation reporting), it needs a new table plus a decision on write frequency
(per open, per scroll-complete, per video position) — and see chapter 80 for the
privacy implications of storing viewing behaviour.

## 5. Exam attempt lifecycle (the integrity-critical path)

`src/lib/exams.functions.ts` + `src/lib/exam-integrity.ts` + `src/hooks/useProctor.ts`.

```text
openExamAttempt      → checks publication window, enrollment, requires_mfa
                       (exam_attempts.mfa_verified), creates/returns the attempt
answers saved        → JSONB on the attempt
logExamViolation     → appends to exam_violations, increments violation_count,
                       may set locked/locked_reason/locked_at
submitExamAttempt    → server-side scoring; short answers/essays go to
                       exam_answer_grades for human marking
voidExamAttempt      → registrar/exam-board action, audited
clearExamFlags       → clears proctor flags, audited
```

Edge cases to study deliberately:
- **Resume after network loss** — the attempt row survives; the client re-opens
  the same attempt. Verify what happens to answers typed while offline (they live
  in component state until the next save).
- **Clock trust** — `duration_minutes` vs. server timestamps: the server must be
  authoritative on expiry. Confirm where the cut-off is evaluated.
- **Double submit** — check that a second `submitExamAttempt` cannot overwrite
  `submitted_at`/scores.
- **Locked attempt** — a proctor lock must block further answer writes, not just
  hide the UI.

## 6. Caching and performance

- No server cache and no Redis. Caching is entirely TanStack Query on the client:
  `staleTime` 60 s, `gcTime` 10 min, `refetchOnWindowFocus: false`,
  `refetchOnReconnect: "always"`, `retry: 1` (`src/router.tsx`).
- Realtime nudges exist via `src/hooks/useRealtimeRefresh.ts` for surfaces that
  must not go stale.
- `buildCourseOverview` is the anti-N+1 pattern: batch related reads inside one
  server fn instead of many client round trips. Copy it rather than inventing a
  new shape.
- Known cost centres worth measuring in Week 3: `studentStanding` reads up to
  1000 enrollment rows per evaluation; gradebook and analytics pages fan out over
  courses; `buildCourseOverview` issues ~10 queries per page load.

## 7. Failure modes

| Failure | Symptom | Where to look |
| --- | --- | --- |
| Signed URL expired mid-session | broken file/video, 400 from Storage | resolution helper in `src/lib/storage.ts` |
| Missing `EXECUTE` on a `private.*` helper | page loads but lists are empty | policy → helper grants (chapter 20 §6) |
| `grades_released` false | scores absent though grading is done | `buildCourseOverview` derivation, `grade-release.server.ts` |
| Upload rejected | `FILE_TOO_LARGE`, `FILE_TYPE_NOT_ALLOWED`, `UPLOAD_RATE_LIMITED` | `uploadFile()` |
| Weight edit rejected | category weights exceed 100 | `enforce_category_weight_total()` |

## 8. Exercises (Week 1–3)

1. Instrument one course page load and count the queries; propose which ones can
   be merged or deferred.
2. Force a signed-URL expiry and document the user-visible behaviour.
3. Take an exam as a student, kill the network mid-attempt, resume, and write down
   exactly what was lost.
4. Draft the `content_progress` table you would add, including the RLS policies
   and the retention rule from chapter 80.
