# 60 — Payments — Under Development (excluded from this study)

**Status: Under Development. Explicitly out of scope for this onboarding pack.**

No deep technical analysis of the payment gateway, subscription logic, or billing
history is included, by direction. Do not schedule study time against it and do
not extend it without a separate mandate.

## What you only need to know

- Online checkout is frozen behind a build-time flag:
  `FEATURE_FLAGS.onlinePayments = false` in `src/lib/feature-flags.ts`. Every
  entry point (UI action, server function, webhook route) refuses to run while
  the flag is false. Flipping the flag is the only step to re-enable; grep the
  flag name to see every gate.
- Frozen surfaces: ShamCash checkout, the `payment_attempts` ledger,
  reconciliation, and the webhook route
  `src/routes/api/public/payments/shamcash.ts`. A 503 from that route with no
  `SHAMCASH_WEBHOOK_SECRET` configured is expected, not a bug.
- **Not frozen, and in scope for other chapters:** invoices (`invoices`,
  `invoice_lines`, trigger-recomputed totals), student balances, manually
  recorded payments (`payment_records`), receipts, and fee schedules. These are
  ordinary academic-finance data.
- Rationale and the exact resume checklist live in
  `docs/08-payments-shamcash-frozen.md`.

## Dependency edges other pipelines must tolerate

| Pipeline | Edge | Required behaviour while frozen |
| --- | --- | --- |
| Enrollment | `course_offerings.per_credit_amount`, fee schedules | enrollment must never block on payment state |
| Student services | invoice/receipt views | render invoices and manual payments; hide "pay online" affordances |
| Admissions | application fees | treated as offline/manual |

If you find a code path that hard-depends on a live gateway, that is a bug to
report — not something to fix inside this study.
