# 30 — Course Enrollment Pipeline

## 1. State flow

```text
browse catalogue            /programs-info (public)  ·  /courses (signed-in)
      │
      ▼
course detail               /courses/$courseId  → buildCourseOverview()
      │
      ▼
eligibility evaluation      getEnrollmentEligibility  → evaluatePrerequisites()
      │            ┌─ not satisfied ─▶ blocked (missing codes surfaced)
      ▼            └─ satisfied ─────▶ insert
enrollment row              public.enrollments (unique student+course+term)
      │
      ▼
access rights               derived, not provisioned: resolveCourseAccess()
                            reads `enrollments` on every request
      │
      ▼
grading / completion        computed_total, grade_letter, grade_code, final_released
```

There is **no** separate "provisioning" step and no Enrollment→Content service
call. Content access is a *read-time* derivation from the enrollment row
(`src/lib/courses.server.ts:resolveCourseAccess`). That is the single most
important architectural fact in this pipeline: coupling is by table, not by API.

## 2. Data model

`public.enrollments`
- `id`, `student_id → students`, `course_id → courses`, `term_id → academic_terms`
- grades: `grade` (numeric), `grade_letter`, `grade_code` (`I|P|NC|AU`, CHECK),
  `computed_total`, `computed_at`, `final_released`
- `UNIQUE (student_id, course_id, term_id)` — the real idempotency guard
- `term_id` FK is `ON DELETE RESTRICT`; student/course FKs cascade

Supporting tables: `course_offerings` (`capacity`, `enrolled_count`,
`enrollment_status`: draft/open/closed/waitlist/cancelled, `per_credit_amount`),
`prerequisite_groups` + `prerequisite_group_items`, `program_requirements`,
`study_plans` / `study_plan_courses`, `academic_terms`.

## 3. Prerequisite engine — two implementations, one meaning

| Layer | Code | Role |
| --- | --- | --- |
| Pure TS | `src/lib/curriculum.ts` (`evaluatePrerequisites`, `buildDegreeAudit`) | UX: explain *why* a student is blocked, list missing codes; unit-tested in `curriculum.test.ts` |
| SQL | `public.unmet_prerequisites()` + `enforce_prerequisites()` BEFORE INSERT trigger on `enrollments` | Enforcement: refuses the row regardless of which client inserts it |

Both evaluate the same concepts: groups with `logic = all | any`, per-item
`min_grade_letter` (compared through `grade_points_for_letter`), corequisites
(satisfied by concurrent enrollment), `min_credits_completed`, and
`min_standing_term`.

Standing inputs, as computed in `studentStanding` (`curriculum.server.ts`) and
`student_credits_earned()`:
- a course counts as passed when `grade_code = 'P'` or (`grade_code IS NULL` and
  `grade >= 50`);
- credits earned = sum of `courses.credits` over passed enrollments;
- `standingTerm` = **count of distinct terms the student has enrollments in**.

> Watch this: standing is a proxy (distinct term count), not an academic-year
> field. It is a legitimate design choice, but it is not the same as "year 3", and
> a student who withdrew for a term reads lower than reality.

The trigger short-circuits for `service_role`, which is exactly how documented
waivers get through.

## 4. The enrollment write (`enrollStudent`, `curriculum.server.ts`)

```text
requireStaff(ctx)                        ← students cannot self-enroll here
checkEligibility(student, course)
  ├─ satisfied            → insert via ctx.supabase (RLS as caller; trigger re-checks)
  └─ not satisfied
       ├─ !input.override → throw prerequisites_not_met (+ missing[] attached)
       └─  input.override → insert via supabaseAdmin (service_role bypasses the trigger)
writeAudit("enrollments.create", …, { prerequisite_override, override_reason, missing })
return { ok, overridden }
```

Why two clients: the normal path must remain subject to RLS *and* the SQL
trigger; the waiver path must be able to pass the trigger, and the only way to do
that is service role. The override is never silent — reason and missing codes go
into `audit_log`.

Server-fn entry points (`src/lib/curriculum.functions.ts`):
`getEnrollmentEligibility`, `enrollWithPrerequisiteCheck`, `getDegreeAudit`, plus
the prerequisite/requirement CRUD used by registrars.

## 5. Concurrency and transactions — read this carefully

What is safe:
- **Double enrollment** — `UNIQUE (student_id, course_id, term_id)` makes a
  duplicate insert fail atomically. Two concurrent clicks cannot create two rows.
- **Prerequisite races** — evaluated inside the trigger, in the same statement as
  the insert.
- **Print jobs / payment settlement** elsewhere in the system use advisory locks
  and `FOR UPDATE SKIP LOCKED` — the patterns to copy if you need them here.

What is **not** safe today (confirmed by inspection of the schema and code):

1. **Seat capacity is not enforced.** `course_offerings.capacity` and
   `enrolled_count` exist, but nothing increments `enrolled_count`, no trigger
   compares enrollments against `capacity`, and `enrollStudent` never reads the
   offering. `enrollment_status` (`open/closed/waitlist`) is likewise not
   consulted at write time. Two registrars enrolling into a full section both
   succeed; an offering marked `closed` still accepts rows.
2. **No multi-statement transaction.** `checkEligibility` → insert → audit are
   three separate round trips over PostgREST. Read-then-write is a TOCTOU window
   (harmless for prerequisites because the trigger re-checks; **not** harmless for
   any capacity check added in application code), and the audit write can fail
   *after* the enrollment succeeded, leaving an unaudited enrollment.
3. **Waitlist has no mechanics** — the enum value exists, the behaviour does not.

Recommended fix direction (proposal, not current state): move enrollment into a
single `SECURITY DEFINER` SQL function that locks the offering row
(`SELECT … FOR UPDATE`), re-counts enrollments, compares to `capacity`, respects
`enrollment_status`, inserts, and writes the audit row in the same transaction.
That collapses all three problems at once.

## 6. Failure modes

| Failure | Current behaviour | Consequence |
| --- | --- | --- |
| Prerequisites unmet | `prerequisites_not_met` + missing codes → UI list | correct |
| Duplicate enrollment | unique-violation → generic error surfaces | correct outcome, poor message; worth mapping to a friendly code |
| Audit insert fails after successful insert | enrollment persists, no audit row | silent compliance gap |
| Section over capacity | succeeds | over-enrolled section, discovered later by humans |
| Override without reason | `override_reason` may be null | weak accountability; consider requiring it |
| Enrollment deleted | grades cascade away with the row | verify this is intended before building on it |

## 7. Where students actually appear enrolled

- `/enrollments` (`src/routes/_authenticated/enrollments.tsx`) — registrar view.
- `/courses`, `/courses/$courseId` — `resolveCourseAccess` grants access when
  `isStaff || isInstructor || isEnrolled`.
- `/curriculum` — degree audit and prerequisite management.
- `/gradebook`, `/grading` — course-scoped teacher access via
  `course_instructors` (`src/lib/course-access.server.ts`), so a bare `teacher`
  role never reaches another course's grades.

## 8. Exercises (Week 2)

1. Trace one `enrollWithPrerequisiteCheck` call from the button to the audit row,
   listing every network hop and every SQL guard it passes.
2. Construct a student who fails an `any`-logic group and confirm the missing
   codes reported by the TS engine match `unmet_prerequisites()`.
3. Prove or disprove the capacity gap on a scratch offering, then write the
   proposed SQL function signature (do not deploy it).
4. Delete an audit row and describe how you would detect the same situation in
   production today. (Hint: you currently cannot — that is a chapter 70 item.)
