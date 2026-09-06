# Plan: Scholarships, Library, Alumni, Surveys, Offline Reading

## Complete revised specification with all fixes integrated

Substitute eligibility (Phase 2 of leave and timetable) is finished and live. This plan covers the four modules prioritised, in build order, with offline reading last.

**Core principles**: The database is the authority (access rules and triggers). Nothing sensitive is duplicated into new tables. Every decision that affects money or a record is written to the audit trail. No readable ID numbers or health data anywhere. No false confidence from incomplete offline data.

---

## 1. Scholarships and Fee Waivers

**What it does**: Records an award for a student and reduces what they owe, without anyone editing an invoice by hand. Tracks decisions, appeals, and maintains an immutable audit trail for accreditors.

### Data model

- **Scholarship programmes**
  - Name (Arabic/English), funder, kind (percentage of tuition, fixed amount, or full waiver), value per award
  - Active period (academic year or date range)
  - Number of seats per term (explicit binding; cannot be overbooked without finance approval)
  - Status (active/inactive)
  - Display order for student-facing listings
- **Awards**
  - Student, programme, term, proposed amount, final amount (after any adjustment)
  - Status workflow: `proposed` → `approved` → `active` → `ended` → `revoked`
  - Decision trail: who proposed, who approved, when each change happened
  - Required reason on rejection or revocation (stored in audit trail, not editable)
  - Appeal flag: `can_appeal` (true for 14 days after rejection/revocation, then false)
  - Related invoice lines (read-only reference to fee category lines created by this award)
- **Appeals**
  - Award ID, student statement, submission date, status (`submitted` → `reviewed` → `upheld`/`denied`)
  - Reviewer notes, decision date, outcome reason
  - Original decision preserved; appeal decision separate
- **Money link**
  - Approved award writes a waiver or discount line on that student's invoice for that term using existing fee categories (`waiver`, `scholarship`, `discount`)
  - Invoice totals and balances recomputed by existing triggers; no money recalculation in app
  - Revoking an award reverses its invoice line; full audit entry with timestamp
  - Scholarship value cannot exceed the tuition amount for that term (checked by trigger; error message specifies the cap)

### Access control

- Finance staff and registry staff: propose awards
- Finance staff only: approve or reject awards, review appeals, approve appeal outcomes
- Registry staff: manage scholarship programmes
- Students: see only their own awards on the fees page; see appeal status if they submitted one
- Nobody else: sees another student's award or appeal

### Appeals process (new)

- A student can appeal within 14 days of rejection or revocation via a link on the fees page
- Appeal includes: student's written explanation, and optionally a contact phone/email
- Finance staff review all appeals in a queue and either uphold the original decision or grant the award
- Approved appeals write a new award record (dated after the original) so history is unbroken
- Student receives email notification of appeal outcome; template includes appeal decision reason

### Audit and reporting

- Every award state change (including seat-count adjustments) logged with timestamp, actor, and reason
- Scholarships report (admin-only): export by programme, term, and funder for accreditor audits
- Finance dashboard: remaining seats per programme per term, pending appeals, upcoming award ends

### Screens

- **Administration tab** → Scholarships section
  - Scholarship programmes: CRUD with active/inactive toggle
  - Award queue: proposed awards waiting approval, with bulk approve/reject
  - Active awards: running list by term, with revocation option and reason prompt
  - Appeals queue: pending appeals with reviewer notes field
  - Scholarships report: filterable by term, programme, funder; exportable as CSV/PDF
- **Student fees page**
  - Read-only "My scholarships" block showing: programme name, term, amount, status
  - Appeal button (visible for 14 days after rejection/revocation)
  - "View appeal status" link if appeal was submitted

### Validation rules (in database triggers)

1. An award amount cannot exceed the tuition for that term
2. A student cannot hold two overlapping active awards on the same term unless finance records an explicit **waiver reason** (stored in audit trail)
3. Revoking an award reverses its invoice line rather than deleting history
4. Seat count per term is binding; approving an award past the seat limit fails with error specifying available seats
5. Appeals close 14 days after rejection/revocation date; submitted after that are refused with explanatory message

---

## 2. Library

**What it does**: Tracks titles, physical copies, and who has what. Manages loans, reservations, and conditions with automatic overdue enforcement.

### Data model

- **Titles**
  - Arabic/English title, author, ISBN, subject category (dropdown: curated institutional list)
  - Language (dropdown: Arabic, English, other)
  - Shelf location (Dewey code or simplified category)
  - Added date, last-updated date
  - Read-only view count (incremented by catalogue searches)
- **Copies**
  - One row per physical item with unique barcode (human-readable, not sequential)
  - Title reference, condition (dropdown: `good`, `worn`, `damaged`, `missing`, `withdrawn`)
  - Acquisition date, condition-assessed date
  - Status flags: `available`, `on_loan`, `reserved`, `withdrawn` (derived from loans/reservations/condition)
  - A title with no `available` copies cannot be borrowed (but can be reserved)
- **Loans**
  - Copy (unique; a copy can only have one active loan)
  - Borrower, borrowed date, due date, return date
  - Renewal count, last-renewal date
  - Status: `active`, `returned`, `overdue`
  - Overdue is derived: `status = 'active' AND now() > due_date + grace_period`
  - Grace period: 3 calendar days (configurable in settings; overdue enforcement does not kick in until grace period passes)
- **Reservations**
  - Title, borrower, submission date, queue position (1-based rank per title)
  - Status: `waiting`, `ready_for_pickup`, `cancelled`, `fulfilled`
  - When a copy is returned and reservations exist, the highest-ranked waiter is notified and moved to `ready_for_pickup` with a 7-day hold
- **Lost/Damaged Items** (new)
  - Copy ID, type (`lost`, `damaged`, `write_off`), reported date, reported by (staff member)
  - Borrower at time of report (if on loan), action taken (whether charge applied)
  - Damage description and condition photo reference (optional external link)
  - Write-off is permanent; copy status becomes `withdrawn` and cannot be loaned

### Rules engine

- **Borrowing limits** (per role, per borrower, active loans only)
  - Students: 5 copies max, 21-day loan period, 2 renewals max
  - Faculty/staff: 10 copies max, 42-day loan period, unlimited renewals
  - Overdue blocking: a borrower with any overdue loan cannot borrow new copies; message specifies which item is overdue
- **Renewal rules**
  - A copy cannot be renewed if:
    - It is already reserved (next person waiting needs access)
    - The current loan is already overdue
    - Renewal count has reached the limit for that role
  - Renewal resets the due date without changing the borrow date
- **Reservation queue**
  - One queue per title; queue position is public (e.g., "You are #3 on the waitlist")
  - When a copy comes back, the next person in queue is notified
  - Hold is 7 days; if not collected, the next person in queue is notified
  - A student can cancel their own reservation; staff can remove anyone from queue with a reason

### Access control

- Library staff: issue loans, process returns, manage reservations, record lost/damaged items, manage titles and copies
- All users: search the catalogue (returns only titles and availability, not borrower data)
- A borrower: sees only their own loans, reservations, and due dates
- Students: can place and cancel their own reservations; see renewal options
- Staff/faculty: cannot see another person's loans

### Notices

- Due-soon reminders: sent 3 days before due date through existing email_outbox
- Overdue reminders: sent at 7 days overdue, then weekly until returned (reuse email_outbox and unsubscribe rules)
- Reservation ready: sent when a copy becomes available and borrower is next in queue
- Hold expiring: sent on day 6 of 7-day hold period as a courtesy reminder

### Screens

- **Library section** (main)
  - Catalogue search: title/author/ISBN/subject, with filters for language and location
  - Copy status visible (available/on loan with due date if borrower is user)
  - "Reserve" button (if all copies on loan and user not already reserved)
- **Library → Desk** (staff only)
  - Issue loan: scan barcode or search by title/student ID
  - Process return: scan barcode, system shows due date and overdue status
  - Manage lost/damaged: change copy condition with reason; triggers audit entry
  - Reservation queue: view all waiters for a title; notify next person manually
- **My loans** (student/staff self-service)
  - Active loans with due dates, overdue status (red flag if past grace period)
  - Renewal button (enabled/disabled based on rules; tooltip explains why if disabled)
  - Reservation queue position and hold status

### Validation rules (in database triggers)

1. A copy status is derived from current loans/reservations, not editable directly
2. Copy cannot be loaned if condition is `damaged`, `missing`, or `withdrawn`
3. Borrowing blocked while borrower has active overdue loan; error message specifies the item
4. Copy cannot be renewed if reserved or already overdue
5. Renewal count incremented; validated against role-based max before allowing
6. Reservation automatically fulfilled when top-ranked copy returned; hold created with 7-day expiry
7. Overdue flag derived (not stored), calculated as: loan active AND `now() > due_date + 3 days`
8. Lost/damaged copies cannot be re-loaned; status permanently `withdrawn`

---

## 3. Alumni Tracking

**What it does**: Keeps in touch with graduates and reports on outcomes. Creates alumni records from graduation, collects employment history via survey or direct entry, and enforces consent and data retention.

### Data model

- **Alumni records**
  - Created automatically when a student graduates (via a background job triggered by graduation status in student records)
  - Never typed twice; one alumni record per graduate
  - Graduation term, programme, final award/GPA
  - Contact email, phone (copied from student record at graduation; can be updated by alumnus)
  - Contact preferences: `email`, `phone`, `none` (explicit opt-out)
  - Consent flag: `marketing_consent` (boolean, default false; must be explicitly checked)
  - Employment status: `employed`, `further_study`, `seeking`, `other` (default null)
  - Last-updated date, created date
  - Deletion date (null until scheduled retention purge)
- **Employment history** (one record per job per alumnus)
  - Alumnus ID, employer name, job title, sector (dropdown: curated taxonomy)
  - Start date, end date (null if current)
  - Field-related flag: `relates_to_degree` (boolean; user selects manually or system infers from sector)
  - Employment type (dropdown: `full_time`, `part_time`, `self_employed`, `volunteer`, `further_study`)
  - Added date, updated date
  - Source: `alumni_survey`, `direct_entry`, `employer_report` (for future integrations)
- **Consent log** (audit trail)
  - Alumnus ID, consent type (`marketing`, `data_retention`, etc.), value (true/false), date, method (`portal`, `email`, `phone_call`)
  - Explicit record of when consent was obtained
- **Outcome metrics** (derived, not stored)
  - Computed on-read for reporting; never cached
  - Definitions: employment rate (employed / total by grad year), time-to-first-job (median days from graduation to first employment), field-relevance rate (field-related jobs / total employed)

### Consent collection flow (new)

1. **At graduation**: Alumni record created with `marketing_consent = false`. Student can opt-in via email sent 1 week after graduation.
2. **Email template**: Includes link to alumni portal; one-click consent or "skip for now" (can re-consent later).
3. **First portal login**: Alumni portal shows consent prompt if not yet given; can opt-in or permanently dismiss.
4. **Retention policy**: Consent is retained indefinitely; no message is sent to a graduate who has not opted in to `marketing_consent`.

### Access control

- Alumni relations staff: view all alumni records, manage employment history, create/review reports
- Registry staff: create alumni records (automatic), correct employment data on request via existing correction-request flow
- Graduate (alumnus): view and update their own contact info and employment history; cannot see other alumni
- Administrators: run retention/deletion reports and batch deletes; no manual deletion of individual records

### Reporting and retention

- **Employment outcomes report** (read-only, staff-only)
  - Employment rate by programme and graduation year
  - Median time-to-first-job by programme
  - Field-relevance percentage by programme
  - All aggregated on-read; no caching
  - Minimum threshold: only show metrics if ≥ 5 alumni in cohort (avoids de-anonymization)
- **Audit snapshots** (new)
  - Timestamp the last-computed employment metrics alongside the report when exported
  - Auditors can request: "employment rate as of [date]" for accreditation purposes
- **Retention policy** (enforced by scheduled job, documented in system bible)
  - Graduate supporting records (non-employment): 6 years after graduation
  - Employment history: 6 years after most recent update
  - Awards and degree records: permanent
  - Contacts with `marketing_consent = false` are deprioritized; no outreach, but records retained for the full period
  - Deletion: records are soft-deleted (deletion_date set); not removed from database until full purge cycle
- **Retention refusal**: If a request to delete is refused (e.g., legal hold), reuse existing verbatim wording from the correction-request system: "This record is subject to a retention hold and cannot be deleted at this time. Please contact registry."

### Screens

- **Alumni section** (admin/alumni relations)
  - Alumni directory: searchable by name, programme, graduation year
  - Individual alumnus record: view/edit contact, update employment history, view consent status
  - Employment history timeline: add/edit jobs
  - Outcomes report: filterable by programme and year; export to CSV/PDF with timestamp
- **Alumni portal** (graduate-accessible)
  - My profile: view and update contact email/phone
  - My employment history: add/edit jobs with descriptions
  - Consent management: toggle marketing opt-in/out
  - View my data: summary of what is stored

### Validation rules (in database triggers)

1. Alumni record created only via graduation workflow; cannot be manually created
2. Consent log appended on every consent change; immutable record
3. Employment records require employment type and sector
4. Field-relevance flag must be manually set or explicitly inferred from sector taxonomy; no auto-set without audit trail
5. No outreach email sent to alumnus without `marketing_consent = true`
6. Retention job soft-deletes records after expiry date; non-restoreable records logged
7. Outcome metrics computed on-read only; minimum cohort size ≥ 5 before display

---

## 4. Surveys

**What it does**: Course evaluations and staff questionnaires, answered anonymously where it matters. Enforces anonymity at the database level.

### Data model

- **Surveys**
  - Title, description, audience type:
    - `course_offering` (tied to a specific course/term/instructor)
    - `role` (e.g., "All administrators", "All faculty")
    - `everyone` (institution-wide)
  - Open date, close date, anonymous flag (immutable after creation)
  - Min responses for results display (default 5; configurable per survey)
  - Response deadline reminder sent (boolean flag; sent 48 hours before close)
  - Visibility: staff-only or published to audience
- **Questions**
  - Survey ID, question text (Arabic/English), question type (dropdown):
    - `scale` (5-point or custom range)
    - `single_choice` (radio buttons)
    - `multiple_choice` (checkboxes)
    - `free_text` (textarea; markdown support)
  - Required flag (boolean)
  - Options (for choice questions; stored as JSON array)
  - Display order, active flag (for edit safety; inactive questions hidden)
  - Added date, last-modified date
- **Responses** (anonymous structure, new)
  - For **non-anonymous** surveys:
    - Response ID, survey ID, respondent ID, submitted date, status (`draft`, `submitted`)
    - Individual answer rows: question ID, respondent ID, answer text/value
  - For **anonymous** surveys (critical separation):
    - Response ID, survey ID, submitted date
    - Individual answer rows: question ID, answer text/value (no respondent ID)
    - Separate table: `survey_respondent_tracker` (respondent ID, survey ID) — only records that person responded, no link to answers
    - This separation is enforced in database schema; no foreign key from answers to respondent_id
    - Application layer never queries both tables in one view
- **Response validation**
  - One submission per person per survey (enforced by trigger on respondent_tracker table for anonymous surveys)
  - Enforced by unique index: `(survey_id, respondent_id)` for non-anonymous; `(survey_id, respondent_id)` on tracker table only for anonymous

### Anonymity enforcement (critical, database-level)

- **Anonymous survey** design pattern:
  - Create survey with `anonymous = true`
  - Answers stored in `survey_responses` with NO respondent_id column (schema-level enforcement)
  - One-response-per-person tracked in separate `survey_respondent_tracker` table
  - Views/functions that aggregate responses do not join to respondent_tracker
  - Schema comment: "Answers and respondent identity are intentionally separated; no join allowed"
  - Migration includes row-level security: users cannot query survey_responses where `survey_id` has `anonymous = true`
  - Testing includes: manual SELECT on response table for anonymous survey → must return zero rows for identity checks
- **De-anonymization prevention**:
  - Results shown only if response count ≥ min threshold (default 5)
  - Threshold enforced in trigger; aggregate query returns error if count is below threshold
  - For course evaluations, threshold per instructor per course per term (not pooled across terms)
  - Tooltip/help text explains: "Results shown only if at least [N] responses received to protect anonymity"

### Access control

- **Survey builder** (staff only):
  - Create/edit surveys (audience, dates, anonymous flag)
  - View all surveys regardless of audience
  - Publish surveys
- **Respondent** (matches audience):
  - See surveys open for them (course enrollees see their course evals; staff see role-based surveys)
  - Cannot see surveys for other courses or roles
  - Cannot see another respondent's answers (even in non-anonymous surveys)
- **Instructor/head** (course evaluation results only):
  - See aggregated results for their own course(s)
  - Results shown only if min response threshold met
  - Cannot see individual responses or respondent identity
  - Cannot see results for courses they do not teach
- **Administrator** (global admin):
  - View all survey results and aggregate statistics
  - Export anonymized results only (no respondent ID in export, even for non-anonymous surveys)

### Workflow

1. **Creation**: Staff creates survey, sets audience, open/close dates, min responses, and anonymous flag.
2. **Distribution**: On open date, survey appears in "Open for you" list for matching audience.
3. **Reminder**: 48 hours before close date, email reminder sent to respondents who have not yet responded (non-anonymous surveys only; anonymous surveys send no targeted reminders).
4. **Closure**: On close date, survey closes; no new responses accepted.
5. **Results**: Once response count ≥ min threshold, results become visible to authorized users (instructor, admin) as aggregated charts/tables.
6. **Export**: Results exported as CSV/PDF with no respondent identity data.

### Screens

- **Surveys section** (staff)
  - Builder: CRUD surveys, set audience/dates/thresholds/anonymity
  - Question editor: drag-to-order questions; mark required; preview survey
  - Response queue: real-time count of respondents; show "min threshold not met yet" if below limit
  - Results viewer: charts for scale/choice questions; text export for free-text (anonymized)
  - Export: CSV or PDF with timestamp
- **Open for you** (respondent-facing)
  - List of open surveys for this user
  - Course evaluations show course name and instructor (no instructor identity in answers)
  - Status: "Complete" / "In progress" / "Not yet started"
  - Direct link to survey; no back-button shenanigans (form submission hard-stops at close date)
- **Results view** (instructor/admin)
  - Charts: response rate, scale distributions, choice percentages
  - Free-text answers shown in blocks (no attribution)
  - Footnote: "Results shown for [X] responses. Min threshold: [N]."
  - Export button generates CSV with no respondent identity

### Validation rules (in database triggers)

1. A survey is immutable after creation (except for description and close date within 48 hours of close)
2. Anonymous flag is immutable after first response received
3. One response per person per survey enforced by trigger and unique index
4. For anonymous surveys, no foreign key or query join connects answers to respondent identity
5. Results aggregate shown only if response count ≥ min threshold; query returns error if count below
6. Individual answer rows never expose respondent_id to non-admin users in any view/export
7. Closed surveys cannot accept new responses; submitted-after-close triggers rejection
8. Free-text answers sanitized (no raw HTML, no script tags) before display

---

## 5. Offline Reading

**What it does**: Makes already-viewed content available without a network connection. No offline writes; no false confidence from incomplete data.

### Scope

- **Installable app**: Service worker caches static assets and read-only views
- **Cached content** (with "last updated" timestamp visible):
  - Timetable (already viewed by user)
  - Course content text/PDFs (modules, lecture notes)
  - Announcements (all visible to user at time of caching)
  - Student's own profile summary (read-only)
- **Not cached** (no offline access):
  - Forms (registration, requests, submissions)
  - Real-time data (fees balance, grades)
  - Surveys (even if open on device)
  - Library loans (stale data too risky)

### User experience

1. User views timetable online → timetable cached automatically
2. User goes offline → timetable still readable with "Last updated: [time]" label
3. User tries to fill a form offline → button disabled, explanation: "Forms require an internet connection. Check back when you're online."
4. User comes back online → automatic re-sync; new announcements/updates fetched and cached
5. If announcement was withdrawn while offline → user still sees cached version, but next sync removes it with "This announcement is no longer available" note

### Technical implementation

- Service worker caches GET responses for whitelisted endpoints only (no `/api/write`, no `/api/submit`)
- Cache versioning: each app build increments cache version; old caches cleared on app update
- Stale-while-revalidate pattern: serve cached content immediately, fetch updates in background
- Last-updated timestamp stored in cache metadata for each resource
- Offline page shows available cached content and visible "Last updated" times

### Sync and conflict handling (new)

- **On re-connection**: Automatic fetch of latest cached resources (timetable, announcements, course content)
- **Withdrawn announcements**: If announcement is deleted server-side after offline caching, the cached version shows a "no longer available" badge on next sync
- **Stale timetable**: If student's timetable changed while offline (e.g., course dropped), cached version is replaced on sync with notification
- **No offline queue**: Any attempt to write data offline is refused immediately; no queued operations
- **Sync errors**: If re-sync fails (network interruption), offline content remains available; retry on next connection

### Screens

- **Offline indicator** (top bar)
  - "You're offline" badge appears when connection lost
  - Shows which content is available offline
  - Automatic removal when connection restored
- **Offline landing page** (if no content cached)
  - "No offline content yet. View your timetable or course materials to cache them for offline access."
  - List of cacheable sections

### Validation rules

1. Service worker only caches GET requests and read-only data
2. No offline forms: all submit buttons disabled with tooltip explanation
3. Cached content expires after 30 days of no online update; user prompted to refresh
4. Last-updated timestamp always displayed alongside offline content
5. Announcements withdrawn server-side are marked unavailable (not deleted from cache, for audit trail)

---

## Technical Architecture

### Database design

- **One migration per module**: tables, GRANTs, row-level security policies, and validation triggers together
- **Money integrity**: scholarships insert fee lines via function and let existing invoice triggers recompute totals (no in-app recalc)
- **Seat counts, loan limits, one-response-per-person**: enforced by database triggers, not app logic
- **Anonymous survey separation**: `survey_responses` and `survey_respondent_tracker` physically separate with no foreign key
- **Audit trail**: Every state change (awards, copies, appeals, consents) logged with timestamp, actor, and reason

### Server functions

- One per module: `scholarships.functions.ts`, `library.functions.ts`, `alumni.functions.ts`, `surveys.functions.ts`, `offline.functions.ts`
- Thin wrappers over `*.server.ts` logic files
- Every function authorizes the caller by role before any privileged read
- Existing `deny`/refusal-screen behavior reused; refused read never renders as blank page (always shows reason)

### Notifications

- All notices (overdue reminders, appeal outcomes, reservation ready, survey reminders) routed through existing `email_outbox` table
- Inherit retries, unsubscribe tracking, and rate-limiting
- Templates for Arabic and English; sent based on user language preference

### UI/UX

- Arabic and English strings for every new screen
- Logical CSS so right-to-left layout is automatic
- Tooltips for all validation failures (e.g., "Scholarship amount exceeds tuition cap of X")
- Loading states and optimistic updates for form submissions
- Consistent use of modals for confirmations (approve award, mark copy lost, revoke scholarship, etc.)

### Testing

Each module includes automated tests for critical rules:

**Scholarships**:

- Award amount capped at tuition for term
- Student cannot hold two overlapping awards without waiver reason
- Seat count binding; approval past limit fails with error
- Appeals close after 14 days
- Revoked award reverses invoice line

**Library**:

- Borrower with overdue item cannot borrow new copies
- Copy cannot be renewed if reserved or overdue
- Renewal count validated against role limit
- Overdue is derived correctly (grace period + due date)
- Lost/damaged copies marked withdrawn; cannot be re-loaned
- Reservation queue position is accurate

**Alumni**:

- Alumni record created only via graduation workflow
- Consent log immutable; no backdating
- No outreach email sent without `marketing_consent = true`
- Outcome metrics require min 5 alumni in cohort
- Retention job soft-deletes records after expiry

**Surveys**:

- One response per person per survey (enforced for both anonymous and non-anonymous)
- Anonymous survey: answers stored without respondent_id; manual query confirms zero identity data
- Results shown only if min response threshold met
- Individual responses never expose respondent identity in views/exports
- De-anonymization prevented: aggregate by role/course, not pooled

**Offline**:

- GET requests cached; POST/PUT/DELETE always refused offline
- Cached timetable remains readable; "last updated" timestamp visible
- Withdrawn announcements show unavailable badge on next sync
- Service worker clears old cache on app update

### Build order and rollout

1. **Scholarships** (weeks 1–2): Foundation for award workflow; touches invoice system
2. **Library** (weeks 3–4): Independent; complex loan/reservation logic
3. **Alumni** (weeks 5–6): Independent; includes background job for graduation
4. **Surveys** (weeks 7–8): Depends on completed access control patterns; critical anonymity testing
5. **Offline reading** (weeks 9–10): Last; leverages service worker and caching strategies

Each module ships complete and reviewable on its own. No partial rollout.

### System Bible updates

Add sections:

- **Scholarships**: Seat count semantics, appeal process, accreditor audit exports
- **Library**: Overdue grace period definition, lost/damaged write-off workflow
- **Alumni**: Consent collection flow, employment sector taxonomy, retention schedule
- **Surveys**: Anonymity enforcement pattern, minimum response thresholds per survey type
- **Offline**: Sync conflict resolution, cache versioning strategy

---

## Deployment checklist

- [ ] Database migrations tested with existing invoice/fee data
- [ ] Row-level security policies tested for each role
- [ ] Scholarship award cap enforced in dev environment
- [ ] Library triggers prevent borrowing with overdue copy
- [ ] Anonymous survey response table confirmed zero respondent_id
- [ ] Alumni record creation via graduation workflow
- [ ] Survey min-response threshold prevents de-anonymization
- [ ] Offline service worker caches only GET requests
- [ ] Appeal email templates in Arabic and English
- [ ] Overdue reminder templates respect unsubscribe flags
- [ ] Lost/damaged copy audit trail immutable
- [ ] Consent log never backdated or edited
- [ ] Outcome metrics computed on-read (no caching)
- [ ] All new screens tested at 380px mobile viewport
- [ ] Retention job tested with soft-delete recovery
- [ ] All modules include unit and integration tests