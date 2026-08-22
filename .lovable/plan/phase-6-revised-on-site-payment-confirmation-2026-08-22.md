# Phase 6 (revised): On-Site Payment Confirmation

**Revision note:** tightens the RLS insert policy (invoice ownership + field bounds), adds confirm-time re-validation, adds a student self-withdraw path, fixes the field-protection trigger's scope, and makes payment confirmation an explicit human attestation rather than a one-click status flip.

Replaces the ShamCash unfreeze. ShamCash stays frozen (`onlinePayments: false` untouched). Instead, students declare "I paid on site" (cash / bank transfer at the finance office) and an authorized finance staff member confirms or rejects the declaration. Confirmation reuses the **existing** automated pipeline: the `payment_records_recompute_invoice` trigger already recomputes the invoice, issues a numbered receipt, writes the audit trail, and notifies the student when a payment becomes `confirmed`.

## Trust model

This flow is an attestation system, not an automated payment check. The platform never independently verifies that money changed hands — a student's on-site declaration is only a claim. The only thing that turns a claim into a real, invoice-affecting payment is an **authorized finance/registrar staff member personally verifying receipt** — cash counted and in hand, or a bank transfer visible and cleared in the university's account — and then explicitly confirming it in the system. `confirmed_by` / `confirmed_at` are the record of exactly who made that attestation and when, and everything downstream (invoice totals, the receipt, the audit trail, the student notification) is built entirely on top of that one human judgment call.

Two consequences that shape the design below: (1) confirming requires the staff member to re-state the amount actually received, not just accept whatever the student typed — see `confirmOnsitePayment` — and (2) confirmation must be re-validated against the invoice's *current* state, since real time can pass between a student's declaration and a staff member's physical verification of the funds.

## Current state (verified)

- `payment_records` RLS: staff (`registrar`/`finance` roles) manage ALL; owners can only SELECT their own rows. Students **cannot** insert or update — new, narrowly-scoped policies are required (below).
- `recordPayment` in `src/lib/fees.server.ts` already records staff-confirmed offline payments; the new flow feeds into the same table with `status: 'pending'` first.
- Receipt + notification + audit on confirmation: already automatic via trigger. Nothing to rebuild.
- One gap: no field-protection trigger on `payment_records` (unlike `payment_attempts`). Defense-in-depth trigger included below, extended to also govern the new student self-withdraw path.

## Flow

```text
Student                     Finance staff                     Database (existing triggers)
   |  "I paid on site"           |                                    |
   |  amount+method+ref ------>  |  pending claim queue              |
   |                             |                                    |
   |  <-- may withdraw --------> |  status -> withdrawn              |
   |      while still pending    |                                    |
   |                             |                                    |
   |                             |  verifies funds received          |
   |                             |  Confirm (re-enter amount) ------> | status -> confirmed
   |                             |                                    | invoice paid_amount updated
   |  <--- notification ---------|------------------------------------| receipt RCP-YYYY-NNNN issued
   |                             |  Reject (reason) ----------------> | status -> cancelled + reason
   |  <--- notification ---------|------------------------------------|

```

## Step 1 — Database migration

- New INSERT policy on `public.payment_records`: students may insert a row for **their own** `student_id`, for an invoice they actually own, with sane field bounds — a student can never self-confirm or forge confirmation metadata:

```sql
create policy "students_insert_own_pending_payment"
on public.payment_records
for insert
to authenticated
with check (
  status = 'pending'
  and student_id = auth.uid()
  and amount > 0
  and payment_method in ('cash', 'bank_transfer')
  and confirmed_by is null
  and confirmed_at is null
  and exists (
    select 1 from invoices i
    where i.id = invoice_id
      and i.student_id = auth.uid()
      and amount <= (i.total_amount - i.paid_amount)
  )
);

```

(`total_amount`/`paid_amount` on `invoices` are inferred from your doc's own "outstanding" language — adjust to your actual column names. The shape is what matters: ownership *and* current-outstanding, enforced at the DB layer, not only inside `declareOnsitePayment`.)

- New, narrow UPDATE policy letting a student withdraw their own still-pending claim, and nothing else:

```sql
create policy "students_withdraw_own_pending_payment"
on public.payment_records
for update
to authenticated
using (
  student_id = auth.uid()
  and status = 'pending'
)
with check (
  student_id = auth.uid()
  and status = 'withdrawn'
);

```

If `status` is a Postgres enum type, adding `'withdrawn'` needs `alter type ... add value`, which can't run in the same transaction as code that references the new value — split into two migrations if needed.

- Partial unique index `payment_records_one_pending_per_invoice` on `(invoice_id) WHERE status = 'pending'` — one open claim per invoice, race-safe. Unchanged from the original plan.
- `protect_payment_record_fields()` BEFORE UPDATE trigger (mirrors `protect_payment_attempt_fields`), extended:
  - **Non-staff caller:** the only allowed transition is `status: pending -> withdrawn`, on their own row. Every other column — `amount`, `invoice_id`, `payment_method`, `student_id`, `provider_metadata`, and the confirmation/rejection fields — must be unchanged.
  - **Staff, confirming** (`pending -> confirmed`): may update `status`, `confirmed_by`/`confirmed_at`, and `amount` (staff correct the amount to what was actually received — see Step 2).
  - **Staff, rejecting** (`pending -> cancelled`): may update `status` and the rejection reason.
  - **Already-**`confirmed`**,** `cancelled`**, or** `withdrawn` **rows are terminal** — not editable by anyone, staff included. A receipt may already reference the row; nothing about it should move after resolution.
  - `invoice_id` and `student_id` are never mutable by anyone — a payment can't be silently reassigned to a different invoice or student after the fact.
- No new table, no changes to receipt/invoice logic.

## Step 2 — Server logic (`src/lib/onsite-payments.server.ts` + thin `.functions.ts` wrappers)

All via `requireSupabaseAuth`; finance actions role-gated by the existing `FINANCE_ROLES` check (`isFinanceStaff` pattern from `payments.server.ts`); Zod schemas added to `src/lib/fees.schemas.ts`.

- `declareOnsitePayment({ invoiceId, amount, method, reference? })` — student. Validates: invoice exists, payable (not draft/cancelled), caller is the owner, `amount > 0`, `amount <= outstanding`. Inserts `payment_records` row: `status='pending'`, `payment_method` in `cash | bank_transfer`, reference stored in `provider_metadata`. Duplicate pending → catches the `payment_records_one_pending_per_invoice` unique-violation (Postgres `23505`) at the DB layer and maps it to a friendly `claim_already_pending`, so a race between two concurrent declares can't slip past a pre-check `SELECT` and surface a raw DB error instead. Rate-limited (`onsiteDeclare` bucket) + audit log.
- `cancelOwnOnsitePayment({ paymentId })` — student. Only while `status='pending'` and only the caller's own row, enforced by the withdraw policy above. Sets `status='withdrawn'`. No student notification needed — they took the action. Audit log entry for the record.
- `listPendingOnsitePayments({ cursor?, limit? })` — finance queue: pending claims joined with student name + invoice number, paginated so the queue stays usable at semester-start volume.
- `confirmOnsitePayment({ paymentId, confirmedAmount, note? })` — finance. `confirmedAmount` is required; the UI pre-fills it with the declared amount, but the staff member can adjust it to match what they actually verified — this is the moment they're attesting to, not the student's original figure. Before writing anything:
  1. Re-fetches the invoice fresh and re-checks it's still payable.
  2. Re-checks `confirmedAmount <= current outstanding`, computed fresh — never trusted from declare time.
  3. If either check fails, returns a distinct error (`invoice_no_longer_payable` / `amount_exceeds_current_outstanding`) instead of proceeding, telling finance explicitly to reject-and-ask-for-redeclaration or lower `confirmedAmount`.
  If both checks pass: sets `amount = confirmedAmount`, `status='confirmed'`, `confirmed_by/at`. The existing trigger does the rest (invoice totals, receipt, student notification) using the now-verified amount. The audit entry's payload includes the originally-declared amount alongside the confirmed one whenever they differ.
- `rejectOnsitePayment({ paymentId, reason })` — finance. Sets `status='cancelled'`, stores reason, inserts a student notification explaining the rejection. Audit entry.

## Step 3 — UI (student + finance)

- **Student** `/fees`: "Pay on site" button per payable invoice → dialog (amount pre-filled with outstanding, method selector cash/bank transfer, optional reference e.g. deposit slip number). Pending claims show an "Awaiting confirmation" badge with a **Withdraw** action; rejected ones show the reason.
- **Finance** `/fees`: new "On-site confirmations" section (finance roles only, paginated) — table of pending claims (student, invoice #, amount, method, reference, declared-at) with Confirm / Reject actions.
  - **Confirm opens a dialog, not a one-click button.** It shows the declared amount as an editable "amount received" field, with copy along the lines of *"Confirm you have received and verified [amount] via [method] from [student]."* This is the human attestation, not a queue-clearing click.
  - **Reject** requires a rejection reason before it submits.
- Full EN/AR i18n keys; RTL-safe layout per existing patterns.

## Step 4 — Tests

Unit tests (fake-client pattern) covering: amount exceeds outstanding at declare time → refused; non-owner declaration → forbidden; declaring against an `invoice_id` that isn't the caller's own invoice → forbidden at the RLS layer, not only the app layer; duplicate pending claim → refused, including the concurrent-insert case that hits the DB constraint directly rather than a pre-check; withdrawing a pending claim frees the invoice for a new declaration; a withdrawn or rejected claim can never be confirmed; confirm transitions exactly once; confirm re-validates against current outstanding and fails cleanly if the invoice changed since declare time; confirming with an adjusted `confirmedAmount` applies the corrected figure, not the original declared one, and the invoice recompute reflects it; rejection stores reason + notifies; student cannot confirm their own claim, cannot change any field but `status → withdrawn` on their own row, and cannot touch another student's row at all (policy-level assertions documented in the live authz suite).

## Out of scope

- ShamCash / online checkout stays frozen.
- Receipt-image upload with the declaration (can be added later via the existing private-docs storage pattern).

## Technical notes

- New files: `src/lib/onsite-payments.server.ts`, `src/lib/onsite-payments.functions.ts`, `src/lib/onsite-payments.test.ts`; edits to `src/lib/fees.schemas.ts`, `src/lib/rate-limit.server.ts` (new `onsiteDeclare` bucket), `src/routes/_authenticated/fees.tsx`, `src/i18n/en.json`, `src/i18n/ar.json`, plus one migration.
- `.functions.ts` files stay thin wrappers (imports + validated `createServerFn` only); all logic in the `.server.ts` module.
- After the migration is approved, types regenerate and the code follows.