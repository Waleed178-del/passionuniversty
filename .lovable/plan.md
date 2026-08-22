# Phase 6 (revised): On-Site Payment Confirmation

Replaces the ShamCash unfreeze. ShamCash stays frozen (`onlinePayments: false` untouched). Instead, students declare "I paid on site" (cash / bank transfer at the finance office) and an authorized finance staff member confirms or rejects the declaration. Confirmation reuses the **existing** automated pipeline: the `payment_records_recompute_invoice` trigger already recomputes the invoice, issues a numbered receipt, writes the audit trail, and notifies the student when a payment becomes `confirmed`.

## Current state (verified)

- `payment_records` RLS: staff (`registrar`/`finance` roles) manage ALL; owners can only SELECT their own rows. Students **cannot** insert — a new scoped INSERT policy is required.
- `recordPayment` in `src/lib/fees.server.ts` already records staff-confirmed offline payments; the new flow feeds into the same table with `status: 'pending'` first.
- Receipt + notification + audit on confirmation: already automatic via trigger. Nothing to rebuild.
- One gap: no field-protection trigger on `payment_records` (unlike `payment_attempts`). Defense-in-depth trigger included below.

## Flow

```text
Student                Finance staff              Database (existing triggers)
   |  "I paid on site"        |                          |
   |  amount+method+ref  -->  |  pending claim queue     |
   |                          |  Confirm --------------> | status -> confirmed
   |                          |                          | invoice paid_amount updated
   |  <--- notification ------|--------------------------| receipt RCP-YYYY-NNNN issued
   |                          |  Reject ---------------> | status -> cancelled + reason
   |  <--- notification ------|--------------------------|
```

## Step 1 — Database migration

- New INSERT policy on `public.payment_records`: students may insert a row for **their own** `student_id` only, `WITH CHECK (status = 'pending')` — a student can never self-confirm.
- Partial unique index `payment_records_one_pending_per_invoice` on `(invoice_id) WHERE status = 'pending'` — one open claim per invoice; race-safe.
- `protect_payment_record_fields()` BEFORE UPDATE trigger (mirrors `protect_payment_attempt_fields`): non-staff callers cannot change amount/invoice/status; only the staff policy path can confirm or cancel.
- No new table, no changes to receipt/invoice logic.

## Step 2 — Server logic (`src/lib/onsite-payments.server.ts` + thin `.functions.ts` wrappers)

All via `requireSupabaseAuth`; finance actions role-gated by the existing `FINANCE_ROLES` check (`isFinanceStaff` pattern from `payments.server.ts`); Zod schemas added to `src/lib/fees.schemas.ts`.

- `declareOnsitePayment({ invoiceId, amount, method, reference? })` — student. Validates: invoice exists, payable (not draft/cancelled), caller is the owner, `amount <= outstanding`. Inserts `payment_records` row: `status='pending'`, `payment_method` in `cash | bank_transfer`, reference stored in `provider_metadata`. Duplicate pending → friendly `claim_already_pending`. Rate-limited + audit log.
- `listPendingOnsitePayments()` — finance queue: pending claims joined with student name + invoice number.
- `confirmOnsitePayment({ paymentId, note? })` — finance. Sets `status='confirmed'`, `confirmed_by/at`. The existing trigger does the rest (invoice totals, receipt, student notification). Audit entry.
- `rejectOnsitePayment({ paymentId, reason })` — finance. Sets `status='cancelled'`, stores reason, inserts a student notification explaining the rejection. Audit entry.

## Step 3 — UI (student + finance)

- **Student `/fees`**: "Pay on site" button per payable invoice → dialog (amount pre-filled with outstanding, method selector cash/bank transfer, optional reference e.g. deposit slip number). Pending claims render in the payments list with an "Awaiting confirmation" badge; rejected ones show the reason.
- **Finance `/fees`**: new "On-site confirmations" section (visible to finance roles only) — table of pending claims (student, invoice #, amount, method, reference, declared-at) with Confirm / Reject actions and a rejection-reason prompt.
- Full EN/AR i18n keys; RTL-safe layout per existing patterns.

## Step 4 — Tests

Unit tests (fake-client pattern) covering: amount exceeds outstanding → refused; non-owner declaration → forbidden; duplicate pending claim → refused; confirm transitions exactly once; rejection stores reason + notifies; student cannot confirm own claim (policy-level assertion documented in the live authz suite).

## Out of scope

- ShamCash / online checkout stays frozen.
- Receipt-image upload with the declaration (can be added later via the existing private-docs storage pattern).

## Technical notes

- New files: `src/lib/onsite-payments.server.ts`, `src/lib/onsite-payments.functions.ts`, `src/lib/onsite-payments.test.ts`; edits to `src/lib/fees.schemas.ts`, `src/lib/rate-limit.server.ts` (new `onsiteDeclare` bucket), `src/routes/_authenticated/fees.tsx`, `src/i18n/en.json`, `src/i18n/ar.json`, plus one migration.
- `.functions.ts` files stay thin wrappers (imports + validated `createServerFn` only); all logic in the `.server.ts` module.
- After the migration is approved, types regenerate and the code follows.
