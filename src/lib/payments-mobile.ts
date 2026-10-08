/* eslint-disable @typescript-eslint/no-explicit-any -- untyped gateway/DB payloads, validated at the boundary */
/** camelCase DTO for payment attempts, shared by the mobile endpoints. */
export function mapAttempt(a: any) {
  return {
    id: a.id,
    invoiceId: a.invoice_id,
    provider: a.provider_code,
    reference: a.provider_ref,
    checkoutUrl: a.status === "pending" ? (a.checkout_url ?? null) : null,
    amount: Number(a.amount),
    currency: a.currency,
    status: a.status as "pending" | "succeeded" | "failed" | "expired" | "cancelled",
    failureReason: a.failure_reason ?? null,
    needsReview: Boolean(a.needs_review),
    transactionId: a.gateway_tran_id ?? null,
    expiresAt: a.expires_at,
    settledAt: a.settled_at ?? null,
    createdAt: a.created_at,
  };
}
