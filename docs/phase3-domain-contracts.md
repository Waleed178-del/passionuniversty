# Phase 3 — Missing Data Domains: Schema & API Contracts

Design document. The schema in this document is **applied**; the API layer described
here is a contract for implementation, not yet built.

Decisions locked with the product owner:

| Decision | Choice |
| --- | --- |
| Payments | Generic provider abstraction now; Syriatel Cash / Sham Cash pluggable later |
| Billing model | Mixed flat + per-credit, with scholarships and waivers |
| Attendance enforcement | Absence-rate percentage threshold per course offering |
| Prerequisites | Full model: AND/OR groups, minimum grade, co-requisites, standing thresholds |

---

## 1. Shared conventions

- Every table has `id uuid`, `created_at`, `updated_at` with an automatic
  `set_updated_at` trigger.
- Amounts are `numeric(12,2)`; `currency` defaults to `SYP`.
- Permission predicates live in the internal `private` schema and are never callable
  from the browser: `private.is_finance_staff(uuid)`,
  `private.is_instructor_of_course(uuid, uuid)`, `private.owns_student_row(uuid, uuid)`,
  plus the pre-existing `private.has_role(uuid, app_role)`.
- Students read; finance/registrar staff (`staff`, `super_admin`) write.
  `payment_records` and `receipts` are **server-write-only** — the browser never
  inserts them; a server function or verified provider webhook does.
- All money mutations must go through server functions so the invoice total,
  `student_balances`, and the receipt stay consistent in one transaction.

---

## 2. Fees & Billing

### Tables

| Table | Purpose |
| --- | --- |
| `payment_providers` | Provider registry (`syriatel_cash`, `sham_cash`, `bank_transfer`, `cash`). Non-secret config only; credentials stay in secrets. |
| `fee_schedules` | Price list per program + term: `per_credit_amount`, `flat_amount`, `category`. |
| `invoices` | `invoice_number`, `student_id`, `term_id`, `status`, `subtotal_amount`, `discount_amount`, `total_amount`, `paid_amount`, `issued_at`, `due_at`. |
| `invoice_line_items` | `category`, `description_ar/en`, optional `course_id` + `credit_hours`, `quantity`, `unit_amount`, `amount`, `is_credit` (waiver/scholarship/discount lines). |
| `payment_records` | `amount`, `payment_method`, `status`, `provider_transaction_id` (unique per method), `provider_session_id`, `provider_metadata`, `confirmed_at/by`, `failure_reason`. |
| `receipts` | `receipt_number`, `payment_record_id`, `amount`, `balance_after`, `file_path`. |
| `student_balances` | One row per student: `outstanding_balance`, `paid_amount`, `credit_amount`, `last_computed_at`. |

`invoice_status`: `draft, issued, sent, partial, paid, overdue, cancelled`
`fee_category`: `tuition, lab, library, technology, exam, housing, registration, waiver, scholarship, discount, other`
`payment_status`: `pending, confirmed, failed, refunded, cancelled`

### Money rules

```
line.amount        = quantity * unit_amount            -- per-credit lines set quantity = credit_hours
invoice.subtotal   = sum(amount) where is_credit = false
invoice.discount   = sum(amount) where is_credit = true  -- waivers & scholarships
invoice.total      = subtotal - discount
invoice.paid       = sum(payment_records.amount) where status = 'confirmed'
balance.outstanding= sum(invoice.total - invoice.paid) over non-cancelled invoices, floored at 0
balance.credit     = overpayment carried forward
status             = paid when paid >= total; partial when 0 < paid < total;
                     overdue when due_at < now() and paid < total
```

Draft invoices are invisible to students; only `status <> 'draft'` is readable by the owner.

### Payment provider abstraction

One interface, provider adapters behind it. No provider-specific code above this line.

```ts
// src/lib/payments/provider.ts (contract)
export interface PaymentIntent {
  invoiceId: string;
  amount: number;
  currency: string;
  returnUrl: string;
}

export interface PaymentInitResult {
  paymentRecordId: string;
  mode: "redirect" | "manual" | "otp";
  redirectUrl?: string;      // redirect providers
  instructions?: string;     // manual (bank transfer / bursar)
  providerSessionId?: string;
}

export interface PaymentProviderAdapter {
  readonly code: string;                                   // matches payment_providers.code
  initiate(intent: PaymentIntent): Promise<PaymentInitResult>;
  verify(providerTransactionId: string): Promise<{ status: PaymentStatus; amount: number }>;
  parseWebhook(req: Request, rawBody: string): Promise<{
    providerTransactionId: string;
    status: PaymentStatus;
    amount: number;
    signatureValid: boolean;
  }>;
}
```

Adapters ship as `manual` (bank transfer, cash) now; `syriatel_cash` and `sham_cash`
rows are seeded **inactive** until credentials exist.

### Server functions (`src/lib/fees.functions.ts`)

| Function | Auth | Contract |
| --- | --- | --- |
| `generateTermInvoices({ termId, studentIds? })` | finance staff | Builds draft invoices from `fee_schedules` + `enrollments` credits. Idempotent per (student, term). |
| `issueInvoice({ invoiceId, dueAt })` | finance staff | `draft → issued`, stamps `invoice_number`, notifies student. |
| `addLineItem` / `removeLineItem` | finance staff | Recomputes invoice totals in the same transaction. |
| `applyWaiver({ invoiceId, category, amount, reason })` | finance staff | Inserts an `is_credit` line; audited. |
| `initiatePayment({ invoiceId, providerCode, amount })` | invoice owner | Inserts a `pending` `payment_records` row, calls the adapter, returns `PaymentInitResult`. |
| `confirmManualPayment({ paymentRecordId, reference })` | finance staff | `pending → confirmed`, issues a receipt, recomputes balance. |
| `getStudentFinance({ studentId? })` | owner or staff | Invoices + line items + payments + receipts + balance. |
| `recomputeStudentBalance({ studentId })` | staff / server | Rebuilds `student_balances` from source rows. |

Webhook: `src/routes/api/public/payments/$provider.ts` — verify the signature via
`parseWebhook` **before** any write; unknown/invalid signature returns 401 and writes nothing.

---

## 3. Attendance

### Tables

| Table | Purpose |
| --- | --- |
| `class_sessions` | `offering_id`, `course_id`, `room_id`, `instructor_id`, `scheduled_date`, `start_time`, `end_time`, `session_type`, `is_cancelled`. |
| `attendance_records` | Unique per `(session_id, student_id)`: `status`, `reason`, `marked_by`, `marked_at`. |
| `course_attendance_summary` | Unique per `(offering_id, student_id)`: `total_sessions`, `attended`, `absences`, `late_count`, `excused_count`, `absence_rate`, `meets_threshold`. |

`attendance_status`: `present, absent, late, excused`

### Enforcement rule

```
countable   = sessions where is_cancelled = false
absences    = records with status = 'absent'                 -- 'excused' never counts
absence_rate= absences / countable * 100
meets_threshold = absence_rate <= course_offerings.attendance_threshold_rate  -- default 25%
```

`meets_threshold = false` is a **warning surface first**: it blocks final-exam eligibility
only when the registrar flips the offering to enforcing. Late arrivals are tracked
separately and never auto-convert to absences.

### Server functions (`src/lib/attendance.functions.ts`)

| Function | Auth | Contract |
| --- | --- | --- |
| `generateSessions({ offeringId, weeks })` | staff / instructor | Expands `room_schedules` into dated `class_sessions`. Skips duplicates. |
| `getSessionRoster({ sessionId })` | staff / course instructor | Enrolled students + existing marks. |
| `markAttendance({ sessionId, entries[] })` | staff / course instructor | Upsert by `(session_id, student_id)`, stamps `marked_by`, then recomputes the summary. |
| `cancelSession({ sessionId, reason })` | staff / instructor | Sets `is_cancelled`, removes the session from rate denominators. |
| `recomputeAttendanceSummary({ offeringId, studentId? })` | staff / server | Rewrites `course_attendance_summary`. |
| `getStudentAttendance({ studentId?, termId })` | owner or staff | Per-course rate + threshold flag. |

---

## 4. Curriculum & Prerequisites

### Tables

| Table | Purpose |
| --- | --- |
| `program_requirements` | Unique `(program_id, course_id)`: `category`, `is_required`, `credits_toward_degree`, `recommended_term_number`. |
| `prerequisite_groups` | Per course: `logic` (`all`/`any`), `position`, `min_credits_completed`, `min_standing_term`. |
| `prerequisite_group_items` | Per group: `prerequisite_course_id`, `min_grade_letter`, `is_corequisite`. |
| `course_offerings` | `(course_id, term_id, section_number)`: `capacity`, `enrolled_count`, `enrollment_status`, `per_credit_amount`, `attendance_threshold_rate`. |
| `study_plans` / `study_plan_courses` | Per student per program; course status `planned, enrolled, completed, dropped, failed`. |

`requirement_category`: `core, major, elective, general, capstone`

### Prerequisite evaluation

Groups are ANDed with each other; items inside a group combine by the group's `logic`.
"(A and B) or C" is two groups: group 1 `logic=all` with A, B; group 2 `logic=any` with C —
recorded as alternative satisfaction, so a course is eligible when **any** group passes.

```ts
type PrereqFailure =
  | { kind: "missing_course"; courseId: string }
  | { kind: "grade_too_low"; courseId: string; earned: string; required: string }
  | { kind: "corequisite_not_enrolled"; courseId: string }
  | { kind: "insufficient_credits"; have: number; need: number }
  | { kind: "insufficient_standing"; have: number; need: number };

interface EligibilityResult {
  eligible: boolean;
  failures: PrereqFailure[];   // empty when eligible
  overridable: boolean;        // registrar may override with a recorded reason
}
```

Co-requisites are satisfied by concurrent enrolment in the same term, not by prior completion.

### Server functions (`src/lib/curriculum.functions.ts`)

| Function | Auth | Contract |
| --- | --- | --- |
| `checkEligibility({ studentId, courseId, termId })` | owner or staff | Returns `EligibilityResult` from transcript + current enrolments. |
| `registerForOffering({ offeringId })` | student | Runs eligibility, capacity, balance-hold and timetable-clash checks; rejects with a typed reason. |
| `overrideEligibility({ studentId, courseId, reason })` | registrar | Records an audited override. |
| `getDegreeAudit({ studentId? })` | owner or staff | Requirements vs completed/in-progress credits, remaining by category. |
| `upsertStudyPlan` / `setStudyPlanCourse` | registrar (student read-only) | Maintains the plan. |

---

## 5. Rooms & Timetable

### Tables

| Table | Purpose |
| --- | --- |
| `buildings` | `code`, `name_ar/en`, `address`. |
| `rooms` | `(building_id, room_number)`: `capacity`, `kind`, `equipment jsonb`, `is_active`. |
| `room_schedules` | `offering_id`, `room_id`, `day_of_week` 1–7, `start_time`, `end_time`, `weeks_start/end`, `session_type`. |
| `instructor_assignments` | `(offering_id, instructor_id)`, `is_primary`. |

`room_kind`: `classroom, lab, auditorium, studio, office, online`
`session_type`: `lecture, lab, seminar, tutorial, exam`

Constraints already enforced: `end_time > start_time`, `weeks_end >= weeks_start`,
`day_of_week between 1 and 7`. Index `(room_id, day_of_week, start_time)` supports clash queries.

### Clash rule

Two slots clash when they share a room (or a student, or an instructor), overlap in
week range, share a `day_of_week`, and satisfy `a.start < b.end AND b.start < a.end`.
Clash detection is a server function, not a DB constraint — overlap across week ranges
is not expressible in an immutable CHECK.

### Server functions (`src/lib/timetable.functions.ts`)

| Function | Auth | Contract |
| --- | --- | --- |
| `findClashes({ roomId?, offeringId?, instructorId?, slot })` | staff | Returns clashing slots with their owning offerings. |
| `upsertRoomSchedule({ ... })` | registrar | Rejects on room or instructor clash unless `force` + reason. |
| `getStudentTimetable({ studentId?, termId })` | owner or staff | Weekly grid from enrolments → offerings → slots. |
| `getInstructorTimetable({ instructorId?, termId })` | self or staff | Same shape, instructor scope. |
| `getRoomUtilization({ termId })` | staff | Hours booked vs available per room. |

---

## 6. Integration points with existing modules

| Existing | Change required when the API layer is built |
| --- | --- |
| `enrollments` | Gains an `offering_id` link once offerings are populated; `grade_letter` feeds prerequisite minimum-grade checks. |
| `exams` | Final-exam eligibility consults `course_attendance_summary.meets_threshold` and an unpaid-balance hold. |
| `grading.ts` | Unchanged — attendance is a separate eligibility gate, not a grade category, unless a course adds an attendance category. |
| `requests` | `request_payments` stays for per-request fees; term tuition uses `invoices`. Both share the provider abstraction. |
| `notifications` | New `sis`/`system` events: invoice issued, payment confirmed, attendance warning, registration hold. |

## 7. Not in this phase

UI screens, provider credentials, receipt PDF rendering, and the enrolment-to-offering
backfill migration. Those are Phase 4 implementation work.
