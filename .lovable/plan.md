# Admissions reorganisation and course-file visibility

## Goal
One clear path for student applications, each page showing one thing, and course files actually reaching enrolled students (web and phone).

## 1. Prospective applicants inbox (Admissions page)
- Single list of student applications only: name, submission date, application/reference code, status.
- "View full application" button opens the complete submitted form plus every uploaded document (secure short-lived links).
- "Set status" control (under review, needs documents, rejected, accepted).
- "Approve and create account" button: uses the email from the form, generates a strong password, shows name + email + password once with a copy button. Password never stored or logged.
- Remove the duplicated older review panel so staff see one interface; applications made from a signed-in account appear in the same inbox.

## 2. Accepted students page (Students page)
- Show only applicants whose account was created (accepted students); applicants still "submitted" no longer appear here.
- Each student keeps profile, courses, attendance, and the "Reset password" action.

## 3. Staff / teacher applications
- Kept on their own separate tab/page, never mixed with student applications.

## 4. Course files for students
- Reproduce with the real test student session on web `/learning` and phone `/m/courses/...`.
- Fix the cause (access rule or the phone screen query) so a file uploaded to a course the student is enrolled in appears and opens.
- Add tests: enrolled student sees the file; non-enrolled student cannot.

## Technical details
- `students.index.tsx`: filter out `admission_status = submitted` (and other pre-account states).
- `admissions.tsx`: drop `<StaffReview />` for officers; `AdmissionsCrm` reads both account-free applications and wizard-created `admissions` rows into one inbox.
- Reuse existing `admissions-provision.ts` password generation and server-side role checks; audit row per action.
- Verify course_content RLS via an authenticated student session, not the admin client; fix policy via migration if needed.
- Run existing test suite + new authorization tests; Playwright check of inbox, approve flow, and student material view.
