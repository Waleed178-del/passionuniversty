
- [x] Create full test student account (courses, schedule, grades, fees) and report credentials

- [x] ShamCash online payments (web + mobile API) live on staging credentials; mobile report delivered
- [ ] Swap ShamCash staging credentials for production ones and publish (waiting on production keys from ShamCash)

## Academic workflow changes requested October 25
- [x] Inspect the existing workflows and present the execution blueprint before code changes.
- [x] Enrollment selection: student name, university number and faculty; search by name or number.
- [x] Practical/theoretical grades, total out of 100, pass threshold 60; consistent released student results.
- [x] Repair course-material links; authenticated staff checks opened PDF/Word/video with HTTP 206.
- [x] Make section creation directly available when adding timetable meetings.
- [x] Dashboard request-failure state and retry verified; no session-expiry defect reproduced, existing refresh preserved.
- [x] Term/student targeting for learning and assignments, including editing existing scopes; term-organized history preserved.
- [x] Regression tests and authenticated staff save/read-back checks.
- [ ] Student-account end-to-end authorization checks and actual idle-token-expiry reproduction: blocked by permission to mint student sessions; requires a student signed into preview.
