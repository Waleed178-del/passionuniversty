# 08 — ShamCash payments (frozen)

Online checkout is implemented, tested, and **disabled**. This document exists so
the freeze is understood as a deliberate control, not an unfinished feature, and so
resuming is a checklist rather than an archaeology exercise.

## 8.1 Why frozen, not deleted

The gateway contract and merchant credentials are unsettled. Deleting the code
would discard the parts that are hard to get right — idempotent checkout, advisory
lock settlement, replay-proof webhook handling — and guarantee a rewrite later.
Instead one build-time flag closes every entry point while the schema, server
logic, route and tests remain in the repository and keep being type-checked and
unit-tested.

`src/lib/feature-flags.ts`:

```ts
export const FEATURE_FLAGS = { onlinePayments: false } as const;
```

## 8.2 Every gate the flag controls

| Layer | File | Behaviour while `false` |
| --- | --- | --- |
| UI | `src/routes/_authenticated/fees.tsx` | "Pay online", attempts ledger and reconcile button are not rendered |
| UI | `src/components/fees/OnlinePayment.tsx` | components exist but are never mounted |
| RPC | `src/lib/payments.functions.ts` | `assertEnabled()` throws `ErrorCode.FORBIDDEN` in all six functions |
| HTTP | `src/routes/api/public/payments/shamcash.ts` | returns `503 {"ok":false,"error":"provider_disabled"}` before reading the secret or the database |

Defence is layered on purpose: hiding a button is presentation, not security. The
server refuses independently, so a crafted request cannot reach settlement.

A `503` on that endpoint is therefore **expected behaviour**, not an incident. It
may appear in runtime-error reporting as a handled route error with a blank-screen
flag — the route has no UI, so nothing user-facing is broken.

## 8.3 What is unaffected

Invoices, line items, balances, manually recorded payments, receipts, invoice PDFs
and the finance dashboards all work normally. Finance staff record payments
manually; only self-service card/wallet checkout is closed.

## 8.4 Preserved design

- **Idempotency.** `payment_attempts.idempotency_key` is unique. Re-submitting the
  same key returns the existing attempt instead of creating a second charge —
  double-clicking checkout cannot double-bill.
- **Replay defence.** `payment_webhook_events` has a unique `event_id`; a duplicate
  delivery is answered `200 { duplicate: true }`, because gateways retry and a
  retry must be safe rather than rejected.
- **Concurrency.** `settle_payment_attempt()` takes a per-reference advisory lock,
  then treats already-terminal attempts as no-ops. Simultaneous webhook and
  reconciler settlement converge on one outcome.
- **Signature.** HMAC-SHA256 over `<timestamp>.<raw body>`, timing-safe compare,
  with a freshness window so a captured payload cannot be replayed later. Verified
  against the **raw** body before parsing.
- **Reconciliation.** `reconcilePending` polls attempts left pending past a
  threshold, for the case where a webhook never arrives — the system does not
  depend on the network being kind.
- **Amount validation.** Server-side against the invoice's outstanding balance;
  `exceeds_outstanding` and `nothing_due` are rejections, not clamps.

Wire contract and error table: [05 §5.5](./05-api-contracts.md).

## 8.5 Resume checklist

1. Settle the gateway contract: sandbox and production base URLs, exact callback
   payload, status vocabulary, currency and minor-unit convention. Update the
   status map in `src/lib/payments.ts` and `payments.test.ts` to match reality.
2. Confirm the merchant identifiers ShamCash requires on checkout creation and add
   them as unprefixed server secrets.
3. Create one strong random signing secret (`openssl rand -hex 32`), paste it into
   the ShamCash webhook settings for
   `https://passionuniversty.lovable.app/api/public/payments/shamcash`, and save the
   **same** value as `SHAMCASH_WEBHOOK_SECRET`. It is a shared secret: both sides
   must hold the identical string, so it cannot be a generated-and-never-revealed
   value.
4. Flip `onlinePayments` to `true` and publish (unprefixed secrets reach production
   only on publish).
5. Sandbox verification, in order: successful settlement; duplicate `event_id`
   returns `duplicate: true`; tampered signature returns 401; stale timestamp
   returns 401; overpayment rejected with `exceeds_outstanding`; cancelled attempt
   cannot later settle; reconciler settles an attempt whose webhook was suppressed.
6. Real-money smoke test on one small invoice, end to end, including the receipt.
7. Re-run the security scan; confirm `payment_providers.config` remains readable
   only by finance staff and that no attempt row exposes gateway credentials.
8. Watch `payment_webhook_events` for the first days: unsigned or malformed
   deliveries mean the provider configuration drifted from this contract.

## 8.6 Removing the freeze permanently

Once the integration has run cleanly in production, the flag can be deleted along
with the `assertEnabled()` guards and the route short-circuit. Do that as one
commit that also drops the `onlinePayments` entry, so no dead branch is left
implying the feature can still be switched off from code.
