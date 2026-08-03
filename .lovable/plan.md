# Phase 2 — Exam Integrity & Grading

## Assessment of what exists today

- **Exams:** `exams` links to `question_bank` through `exam_questions` (exam_id, question_id, display_order). Every student sees the same questions in the same order. No sections, no random draw, no shuffling, no per-attempt question set.
- **Attempts:** `exam_attempts` stores all answers in one `answers` jsonb blob plus `mfa_verified` and `locked`. There is no per-question score, so an essay cannot be graded individually. `exam_results` holds a single score/max_score/finalized row per attempt.
- **Grading:** the only course grade is a single numeric `enrollments.grade` typed by hand in `/enrollments`. `assignment_submissions.score` exists but never rolls up into it. No weights, no categories, no release gate — students see any grade the moment it is saved.
- **Proctoring:** the warning text exists but nothing is detected, logged, or enforced.

### Flagged constraint: true lockdown is not possible

Only browser APIs are available — no proctoring vendor is connected, and the app is a normal web page (inside an iframe in the editor preview). Fullscreen can be requested and exits detected, tab-switching, blur, copy/paste and right-click can be observed, but a web page cannot block app switching, screen recording, or a second device. So "lockdown" here means: fullscreen required, violations detected and counted, attempt auto-locked past a threshold. It is a deterrent with an audit trail, not a guarantee. Fullscreen is also unavailable in some embedded contexts, so an exam requiring it will refuse to start rather than silently run unprotected.

### Decisions locked in

- Proctoring: soft lockdown, configured per exam (each exam sets whether violations auto-lock and at what threshold).
- Weights: fully custom categories and percentages per course.
- Release: per assessment **and** a separate final-course-grade release.
- Special grades: I / P / NC / AU supported, excluded from the GPA average, with P earning credit toward the degree.

## What gets built

### 1. Proctoring (detect, warn, lock)

New `exam_violations` table (attempt, kind, severity, timestamp, detail). Exams gain proctoring settings: require fullscreen, enforce lock or flag only, violation threshold.

A `useProctor` hook watches for: leaving fullscreen, tab/window blur, visibility change, copy, paste, cut, context menu, and the common devtools shortcuts. Each event is logged server-side and shown to the student as an escalating on-screen warning with a counter ("Warning 2 of 3 — do not leave the exam"). Reaching the threshold on an enforcing exam locks the attempt, records the reason, and ends the exam.

Exams cannot be started until proctoring is armed and — where the exam requires it — MFA has been verified (already built in Phase 1). Instructors see a violation badge on every attempt with the full event list, and can void an attempt or clear the flag as a false positive.

### 2. Exam assembly from the bank

Exams get named sections. Each section either picks specific questions or draws N at random from the bank, filtered by difficulty, and carries its own point weight. Instructors can preview an assembled exam before publishing.

When a student starts an attempt, their question set is materialized and frozen for that attempt (with per-question points and, if shuffling is on, the exact order stored for audit). Two students get different papers; each paper is reproducible afterwards.

### 3. Teacher grading queue

A new grading queue lists everything awaiting a human grade — exam essays and short answers, plus ungraded assignment submissions — grouped by course. Each item shows the student, their answer, the rubric if the question has one, and a score + comment form. Auto-gradable questions are scored on submission as they are now; the queue only holds what needs judgement.

Submitting a grade writes a per-question score, marks the attempt graded once nothing is outstanding, and is audit-logged. Instructors then release: per assessment, or the whole course.

### 4. Gradebook

Each course defines its own weighted categories (e.g. Assignments 40%, Midterm 25%, Final 35%), and each exam/assignment is assigned to a category. One shared calculation module computes category averages, the weighted course total, the letter grade, and the GPA — used identically by every view.

- **Instructor gradebook:** a grid of enrolled students against assessments, grouped by category, with live category and course totals, bulk release/hide, CSV export, and a drill-in per student showing the full weighting breakdown.
- **Student gradebook:** own grades by category, with the breakdown spelled out ("Assignments 85% of 40%, Midterm 92% of 25% → 88.2%"), showing the final grade only once released, plus a trend across courses.
- **Registrar view:** GPA across enrolled courses (credit-weighted, special grades excluded), transcript, and grade distribution per course.

Every grade change records who changed it and the before/after value.

## Technical notes

- **Migrations:** `exam_violations`; `exam_sections`; `exam_attempt_questions` (frozen per-attempt set with points and order); `exam_answer_grades` (per-question score, grader, comment, released flag); `course_grade_categories` (name, weight, course); category + release columns on `exams` and `assignments`; proctoring columns on `exams`; `grade_code` (I/P/NC/AU) and computed-total columns on `enrollments`. Every table gets GRANTs then RLS: students read only their own rows, instructors only their courses (via `course_instructors`), staff/super_admin everything. Weight sums are validated by trigger, not CHECK.
- **Server functions** (`src/lib/exams.functions.ts`, `src/lib/grading.functions.ts`): materialize an attempt's questions, log a violation and decide lock/flag, grade an answer, release grades, recompute a course total. Anything a student must not control — question selection, violation counting, lock decisions, correct answers — stays server-side; correct answers are never sent to the browser during an attempt.
- **Calculation:** `src/lib/grading.ts` grows `categoryAverage`, `courseTotal`, `gpa`, and special-grade handling, all unit-tested; no view recomputes anything itself.
- Existing manual grade entry in `/enrollments` stays as an override for transfer/legacy records, but the computed total becomes the default.

## Out of scope

Attendance, curriculum prerequisites, dashboard and student-detail journeys, CMS/admissions/payments, and general polish — all later phases. Third-party proctoring (identity verification, webcam, screen recording) is not included and would need a vendor.
